import { SFX_CATALOG, triggerSfx, type SfxCatalogItem, type SfxName } from './sfx';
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
 * Streets of Grump - v2.1 "Metal Slug / Modern Arcade Band + '80s/Alt Homage" Web Audio Engine
 *
 * Dual-mode architecture controlled live via `fmSynth.setMixMode('modern' | 'classic')`:
 * - 'modern' (default): Live Neo-Geo / Metal Slug / SoR4 arcade band + '80s/rave synthesis powered by
 *   persistent shared instrument buses (zero per-note WaveShaper/LFO GC churn, Pi Zero 2 W safe):
 *     1. `guitarLeadAmpBus`: Asymmetric tube overdrive (drive 4.2) + guitar cabinet EQ (145Hz HPF,
 *        +5.2dB @ 1.85kHz, 4.45kHz LPF) with full stereo panning for twin `lead_guitar` solos.
 *     2. `guitarRhythmAmpBus`: Dedicated Marshall crunch overdrive (drive 2.6) + cabinet EQ so
 *        strummed `rhythm_guitar` chords never intermodulate with lead solos.
 *     3. `hornBus`: Warm brass-bell saturation + dual horn formants (1.15kHz / 2.65kHz) for punchy
 *        `horn_section` melodies with sforzando `!` bite, `horn_stabs`, `brass_riff`, and `sax_solo`.
 *     4. `rotaryBus`: Single persistent stereo Leslie / tremolo LFO (1.6Hz -> 6.2Hz spin) for
 *        velvety `rhodes_ep` and growling `hammond_organ`.
 *     5. `chorusBus`: Persistent '80s Roland JC-120 stereo chorus / shimmer bus (13ms L / 18ms R,
 *        single 0.58Hz LFO +-2.4ms, 45% wet + 2.8kHz air shelf) for `clean_guitar`, `clean_guitar_arp`,
 *        and `strings` shimmer send.
 *     6. `acidDriveBus`: Persistent TB-303 hard-diode overdrive (drive 5.2, 75Hz HPF -> 5.2kHz LPF)
 *        into `sidechainGain` for screaming `acid` bass and `acid_seq` lines.
 *     7. `talkboxBus`: Persistent soft vocal-tube saturation for true 4-vowel parallel-bandpass
 *        formant wah `talkbox_lead`.
 *   Plus 30Hz sub-rumble HPF, 1.15s stereo plate/hall IR reverb, tempo-synced ping-pong delay,
 *   3 snare characters (`live`, `gated80s`, `breakbeat`), 16-piece drum kit, 21 tracks, and 60 SFX.
 * - 'classic': Authentic dry punchy 16-bit Sega Genesis YM2612-style 2-op FM rendition (bypasses
 *   all modern shared buses cleanly via 22ms ramp, 9.8kHz DAC lowpass) calibrated within +-1.5 dB.
 */

export type AudioMixMode = 'modern' | 'classic';
export type CombatIntensityLevel = 0 | 1 | 2;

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
  [380, 2250]
];

export interface PlaybackPosition {
  bar: number;
  totalBars: number;
  section: SongSection;
  sectionLabel: string;
  step: number;
  playing: boolean;
}

export type { SfxName, SfxCatalogItem, MusicTrackExt, MusicCatalogItem, SongSection, SnareStyle };
export { SFX_CATALOG, SFX_CATALOG as SFX_INFO, MUSIC_TRACK_CATALOG, MUSIC_TRACK_CATALOG as TRACK_INFO };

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
  private musicSubHpf: BiquadFilterNode | null = null;
  private musicDryGain: GainNode | null = null;
  private musicDrumBus: GainNode | null = null;
  private sidechainGain: GainNode | null = null;

  // Persistent Shared Instrument Buses (Metal Slug Modern Arcade Band + '80s/Rave Engine)
  private guitarLeadIn: GainNode | null = null;
  private guitarLeadShaper: WaveShaperNode | null = null;
  private guitarLeadCabMid: BiquadFilterNode | null = null;
  private guitarLeadOut: GainNode | null = null;

  private guitarRhythmIn: GainNode | null = null;
  private guitarRhythmOut: GainNode | null = null;

  private hornIn: GainNode | null = null;
  private hornFormant2: BiquadFilterNode | null = null;
  private hornOut: GainNode | null = null;

  private rotaryIn: GainNode | null = null;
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
  private acidDriveOut: GainNode | null = null;

  private talkboxIn: GainNode | null = null;
  private talkboxOut: GainNode | null = null;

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
    this.hornClipCurve = this.createSoftClipCurve(1.75);
    this.rotaryClipCurve = this.createSoftClipCurve(1.4);
    this.guitarLeadCurve = this.createTubeOverdriveCurve(4.2, 0.14);
    this.guitarRhythmCurve = this.createTubeOverdriveCurve(2.6, 0.09);
    this.acidDriveCurve = this.createDiodeClipCurve(5.2);
    this.talkboxSatCurve = this.createSoftClipCurve(2.2);

    // 1. Output Stage: Master Protective Limiter -> Master Gain -> Analyser (fftSize=64) -> Destination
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

    // 2. Music Bus Chain:
    //    Sidechain / DrumBus / InstrumentBuses -> DryGain -> SubHpf (30Hz) -> LowShelf -> Saturator -> Sparkle -> MixFilter -> PauseGain -> FadeGain -> MusicGain -> Compressor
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
    this.musicLowShelf.gain.value = this.mixMode === 'modern' ? 2.0 : 0;
    this.musicLowShelf.connect(this.musicSaturator);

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

    // 4. Shared Tempo-Synced Stereo Ping-Pong Delay Send (280Hz pre-HPF, returns pre-MixFilter)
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

    this.connectPannedStatic(ctx, lpfL, this.musicSaturator, -0.65);
    this.connectPannedStatic(ctx, lpfR, this.musicSaturator, 0.65);

    // 5. Persistent Shared Instrument Buses (Zero per-note WaveShaper/Cabinet/Leslie GC churn!)

    // 5a. Shared Lead Guitar Tube Amp + Speaker Cabinet Bus
    this.guitarLeadIn = ctx.createGain();
    this.guitarLeadIn.gain.value = 1;
    const glPreHpf = ctx.createBiquadFilter();
    glPreHpf.type = 'highpass';
    glPreHpf.frequency.value = 145;
    glPreHpf.Q.value = 0.7;

    this.guitarLeadShaper = ctx.createWaveShaper();
    this.guitarLeadShaper.curve = this.guitarLeadCurve;
    this.guitarLeadShaper.oversample = this.isLowCpu() ? 'none' : '2x';

    this.guitarLeadCabMid = ctx.createBiquadFilter();
    this.guitarLeadCabMid.type = 'peaking';
    this.guitarLeadCabMid.frequency.value = 1850;
    this.guitarLeadCabMid.gain.value = 5.2;
    this.guitarLeadCabMid.Q.value = 1.3;

    const glCabLpf = ctx.createBiquadFilter();
    glCabLpf.type = 'lowpass';
    glCabLpf.frequency.value = 4450;
    glCabLpf.Q.value = 0.8;

    this.guitarLeadOut = ctx.createGain();
    this.guitarLeadOut.gain.value = this.mixMode === 'modern' ? 0.68 : 0;

    const glVerbSend = ctx.createGain();
    glVerbSend.gain.value = 0.26;
    const glDelaySend = ctx.createGain();
    glDelaySend.gain.value = 0.24;

    this.guitarLeadIn.connect(glPreHpf);
    glPreHpf.connect(this.guitarLeadShaper);
    this.guitarLeadShaper.connect(this.guitarLeadCabMid);
    this.guitarLeadCabMid.connect(glCabLpf);
    glCabLpf.connect(this.guitarLeadOut);
    this.guitarLeadOut.connect(this.musicDryGain);
    this.guitarLeadOut.connect(glVerbSend);
    glVerbSend.connect(this.musicReverbBus);
    this.guitarLeadOut.connect(glDelaySend);
    glDelaySend.connect(this.musicDelayBus);

    // 5b. Shared Rhythm Guitar Marshall Crunch Bus (isolated from Lead to prevent intermodulation!)
    this.guitarRhythmIn = ctx.createGain();
    this.guitarRhythmIn.gain.value = 1;
    const grPreHpf = ctx.createBiquadFilter();
    grPreHpf.type = 'highpass';
    grPreHpf.frequency.value = 160;
    grPreHpf.Q.value = 0.7;

    const grShaper = ctx.createWaveShaper();
    grShaper.curve = this.guitarRhythmCurve;
    grShaper.oversample = 'none';

    const grCabMid = ctx.createBiquadFilter();
    grCabMid.type = 'peaking';
    grCabMid.frequency.value = 1500;
    grCabMid.gain.value = 3.5;
    grCabMid.Q.value = 1.1;

    const grCabLpf = ctx.createBiquadFilter();
    grCabLpf.type = 'lowpass';
    grCabLpf.frequency.value = 3900;
    grCabLpf.Q.value = 0.75;

    this.guitarRhythmOut = ctx.createGain();
    this.guitarRhythmOut.gain.value = this.mixMode === 'modern' ? 0.62 : 0;

    const grVerbSend = ctx.createGain();
    grVerbSend.gain.value = 0.18;

    this.guitarRhythmIn.connect(grPreHpf);
    grPreHpf.connect(grShaper);
    grShaper.connect(grCabMid);
    grCabMid.connect(grCabLpf);
    grCabLpf.connect(this.guitarRhythmOut);
    this.guitarRhythmOut.connect(this.sidechainGain);
    this.guitarRhythmOut.connect(grVerbSend);
    grVerbSend.connect(this.musicReverbBus);

    // 5c. Shared Big-Band Horn & Sax Presence Bus
    this.hornIn = ctx.createGain();
    this.hornIn.gain.value = 1;

    const hornSat = ctx.createWaveShaper();
    hornSat.curve = this.hornClipCurve;
    hornSat.oversample = 'none';

    const hornF1 = ctx.createBiquadFilter();
    hornF1.type = 'peaking';
    hornF1.frequency.value = 1150;
    hornF1.gain.value = 3.5;
    hornF1.Q.value = 1.6;

    this.hornFormant2 = ctx.createBiquadFilter();
    this.hornFormant2.type = 'peaking';
    this.hornFormant2.frequency.value = 2650;
    this.hornFormant2.gain.value = 4.0;
    this.hornFormant2.Q.value = 1.8;

    const hornLpf = ctx.createBiquadFilter();
    hornLpf.type = 'lowpass';
    hornLpf.frequency.value = 6800;
    hornLpf.Q.value = 0.7;

    this.hornOut = ctx.createGain();
    this.hornOut.gain.value = this.mixMode === 'modern' ? 0.86 : 0;

    const hornVerbSend = ctx.createGain();
    hornVerbSend.gain.value = 0.32;
    const hornDelaySend = ctx.createGain();
    hornDelaySend.gain.value = 0.16;

    this.hornIn.connect(hornSat);
    hornSat.connect(hornF1);
    hornF1.connect(this.hornFormant2);
    this.hornFormant2.connect(hornLpf);
    hornLpf.connect(this.hornOut);
    this.hornOut.connect(this.musicDryGain);
    this.hornOut.connect(hornVerbSend);
    hornVerbSend.connect(this.musicReverbBus);
    this.hornOut.connect(hornDelaySend);
    hornDelaySend.connect(this.musicDelayBus);

    // 5d. Shared Leslie Rotary / Rhodes Stereo Tremolo Bus (1 persistent LFO total!)
    this.rotaryIn = ctx.createGain();
    this.rotaryIn.gain.value = 1;

    const rotSat = ctx.createWaveShaper();
    rotSat.curve = this.rotaryClipCurve;
    rotSat.oversample = 'none';

    const rotGainL = ctx.createGain();
    rotGainL.gain.value = 0.82;
    const rotGainR = ctx.createGain();
    rotGainR.gain.value = 0.82;

    this.rotaryOut = ctx.createGain();
    this.rotaryOut.gain.value = this.mixMode === 'modern' ? 0.88 : 0;

    const rotVerbSend = ctx.createGain();
    rotVerbSend.gain.value = 0.34;

    this.rotaryIn.connect(rotSat);
    rotSat.connect(rotGainL);
    rotSat.connect(rotGainR);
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

    // 5e. Persistent '80s Stereo Chorus / Shimmer Bus (13ms L / 18ms R, single 0.58Hz LFO +-2.4ms, 45% wet + 2.8kHz air)
    this.chorusIn = ctx.createGain();
    this.chorusIn.gain.value = 1;

    const chorusDry = ctx.createGain();
    chorusDry.gain.value = 0.62;

    const chorusDelayL = ctx.createDelay(0.05);
    chorusDelayL.delayTime.value = 0.013;
    const chorusDelayR = ctx.createDelay(0.05);
    chorusDelayR.delayTime.value = 0.018;

    const chorusWetL = ctx.createGain();
    chorusWetL.gain.value = 0.45;
    const chorusWetR = ctx.createGain();
    chorusWetR.gain.value = 0.45;

    const chorusAir = ctx.createBiquadFilter();
    chorusAir.type = 'highshelf';
    chorusAir.frequency.value = 2800;
    chorusAir.gain.value = 2.8;

    this.chorusOut = ctx.createGain();
    this.chorusOut.gain.value = this.mixMode === 'modern' ? 0.92 : 0;

    const chorusVerbSend = ctx.createGain();
    chorusVerbSend.gain.value = 0.34;
    const chorusDelaySend = ctx.createGain();
    chorusDelaySend.gain.value = 0.36;

    this.chorusIn.connect(chorusDry);
    chorusDry.connect(chorusAir);
    this.chorusIn.connect(chorusDelayL);
    this.chorusIn.connect(chorusDelayR);
    chorusDelayL.connect(chorusWetL);
    chorusDelayR.connect(chorusWetR);
    this.connectPannedStatic(ctx, chorusWetL, chorusAir, -0.78);
    this.connectPannedStatic(ctx, chorusWetR, chorusAir, 0.78);
    chorusAir.connect(this.chorusOut);
    this.chorusOut.connect(this.musicDryGain);
    this.chorusOut.connect(chorusVerbSend);
    chorusVerbSend.connect(this.musicReverbBus);
    this.chorusOut.connect(chorusDelaySend);
    chorusDelaySend.connect(this.musicDelayBus);

    this.chorusLfo = ctx.createOscillator();
    this.chorusLfo.type = 'sine';
    this.chorusLfo.frequency.value = 0.58;
    this.chorusDepthL = ctx.createGain();
    this.chorusDepthL.gain.value = this.mixMode === 'modern' && !this.isLowCpu() ? 0.0024 : 0;
    this.chorusDepthR = ctx.createGain();
    this.chorusDepthR.gain.value = this.mixMode === 'modern' && !this.isLowCpu() ? -0.0024 : 0;
    this.chorusLfo.connect(this.chorusDepthL);
    this.chorusLfo.connect(this.chorusDepthR);
    this.chorusDepthL.connect(chorusDelayL.delayTime);
    this.chorusDepthR.connect(chorusDelayR.delayTime);
    this.chorusLfo.start();

    // 5f. Persistent TB-303 Hard-Diode Acid Drive Bus (drive 5.2, 75Hz HPF -> 5.2kHz LPF -> sidechainGain)
    this.acidDriveIn = ctx.createGain();
    this.acidDriveIn.gain.value = 1;

    const acidPreHpf = ctx.createBiquadFilter();
    acidPreHpf.type = 'highpass';
    acidPreHpf.frequency.value = 75;
    acidPreHpf.Q.value = 0.7;

    const acidShaper = ctx.createWaveShaper();
    acidShaper.curve = this.acidDriveCurve;
    acidShaper.oversample = 'none';

    const acidPostLpf = ctx.createBiquadFilter();
    acidPostLpf.type = 'lowpass';
    acidPostLpf.frequency.value = 5200;
    acidPostLpf.Q.value = 0.85;

    this.acidDriveOut = ctx.createGain();
    this.acidDriveOut.gain.value = this.mixMode === 'modern' ? 0.64 : 0;

    const acidVerbSend = ctx.createGain();
    acidVerbSend.gain.value = 0.12;
    const acidDelaySend = ctx.createGain();
    acidDelaySend.gain.value = 0.18;

    this.acidDriveIn.connect(acidPreHpf);
    acidPreHpf.connect(acidShaper);
    acidShaper.connect(acidPostLpf);
    acidPostLpf.connect(this.acidDriveOut);
    this.acidDriveOut.connect(this.sidechainGain);
    this.acidDriveOut.connect(acidVerbSend);
    acidVerbSend.connect(this.musicReverbBus);
    this.acidDriveOut.connect(acidDelaySend);
    acidDelaySend.connect(this.musicDelayBus);

    // 5g. Persistent Talkbox Vocal Warmth Bus (light saturation without per-note WaveShaper churn)
    this.talkboxIn = ctx.createGain();
    this.talkboxIn.gain.value = 1;

    const talkboxSat = ctx.createWaveShaper();
    talkboxSat.curve = this.talkboxSatCurve;
    talkboxSat.oversample = 'none';

    this.talkboxOut = ctx.createGain();
    this.talkboxOut.gain.value = this.mixMode === 'modern' ? 0.78 : 0;

    const talkboxVerbSend = ctx.createGain();
    talkboxVerbSend.gain.value = 0.26;
    const talkboxDelaySend = ctx.createGain();
    talkboxDelaySend.gain.value = 0.22;

    this.talkboxIn.connect(talkboxSat);
    talkboxSat.connect(this.talkboxOut);
    this.talkboxOut.connect(this.musicDryGain);
    this.talkboxOut.connect(talkboxVerbSend);
    talkboxVerbSend.connect(this.musicReverbBus);
    this.talkboxOut.connect(talkboxDelaySend);
    talkboxDelaySend.connect(this.musicDelayBus);

    // 6. SFX Bus (dry bypasses musicSaturator for razor-sharp transient punch + shared room reverb)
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

  /** Hard-diode asymmetric clipper with zero DC offset for screaming TB-303 acid resonance. */
  private createDiodeClipCurve(drive: number): Float32Array<ArrayBuffer> {
    const samples = 1024;
    const curve = new Float32Array(new ArrayBuffer(samples * 4));
    const posNorm = Math.tanh(drive * 1.18);
    const negNorm = Math.tanh(drive * 0.86);
    for (let i = 0; i < samples; i++) {
      const x = (i * 2) / (samples - 1) - 1;
      const y = x >= 0 ? Math.tanh(x * drive * 1.18) / posNorm : Math.tanh(x * drive * 0.86) / negNorm;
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
  // Public Control API (100% Backwards-Compatible + v2.0 4-Section Telemetry)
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
    const step = Math.max(0, Math.min(data.length - 1, this.lastRenderedStep));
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
    const track = this.currentTrack ? TRACKS[this.currentTrack] : null;
    const reverbMix = track ? track.reverbMix : 0.34;
    const delayMix = track ? track.delayMix : 0.24;
    const pauseWetScale = this.pausedMuffle ? 0.24 : 1.0;

    if (this.musicSaturator) {
      this.musicSaturator.curve = modern ? this.softClipCurve : null;
    }
    if (this.guitarLeadShaper) {
      this.guitarLeadShaper.oversample = lowCpu ? 'none' : '2x';
    }
    if (this.guitarLeadCabMid) {
      this.guitarLeadCabMid.gain.setTargetAtTime(
        !this.pausedMuffle && this.combatIntensity >= 1 ? 6.7 : 5.2,
        now,
        tc
      );
    }
    if (this.guitarLeadOut) {
      this.guitarLeadOut.gain.setTargetAtTime(modern ? 0.68 : 0, now, tc);
    }
    if (this.guitarRhythmOut) {
      this.guitarRhythmOut.gain.setTargetAtTime(modern ? 0.62 : 0, now, tc);
    }
    if (this.hornFormant2) {
      this.hornFormant2.gain.setTargetAtTime(
        !this.pausedMuffle && this.combatIntensity >= 1 ? 5.2 : 4.0,
        now,
        tc
      );
    }
    if (this.hornOut) {
      this.hornOut.gain.setTargetAtTime(modern ? 0.86 : 0, now, tc);
    }
    if (this.rotaryOut) {
      this.rotaryOut.gain.setTargetAtTime(modern ? 0.88 : 0, now, tc);
    }
    if (this.rotaryLfo) {
      // Smoothly spin Leslie speaker from chorale (1.6Hz) -> rock fast spin (6.2Hz) on high intensity!
      const targetRate = !this.pausedMuffle && this.combatIntensity >= 1 ? 6.2 : 1.6;
      this.rotaryLfo.frequency.setTargetAtTime(targetRate, now, 0.28);
    }
    if (this.rotaryDepthL && this.rotaryDepthR) {
      const depth = modern && !lowCpu ? 0.14 : 0;
      this.rotaryDepthL.gain.setTargetAtTime(depth, now, tc);
      this.rotaryDepthR.gain.setTargetAtTime(-depth, now, tc);
    }
    if (this.chorusOut) {
      this.chorusOut.gain.setTargetAtTime(modern ? 0.92 : 0, now, tc);
    }
    if (this.chorusDepthL && this.chorusDepthR) {
      const cDepth = modern && !lowCpu ? 0.0024 : 0;
      this.chorusDepthL.gain.setTargetAtTime(cDepth, now, tc);
      this.chorusDepthR.gain.setTargetAtTime(-cDepth, now, tc);
    }
    if (this.acidDriveOut) {
      this.acidDriveOut.gain.setTargetAtTime(modern ? 0.64 : 0, now, tc);
    }
    if (this.talkboxOut) {
      this.talkboxOut.gain.setTargetAtTime(modern ? 0.78 : 0, now, tc);
    }
    if (this.musicDryGain) {
      // Calibrate Modern <-> Classic master loudness within +-1.3 dB across all 21 tracks
      this.musicDryGain.gain.setTargetAtTime(modern ? 0.92 : 1.54, now, tc);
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
      this.musicLowShelf.gain.setTargetAtTime(modern ? 2.0 : 0, now, tc);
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

    if (this.currentTrack === track && this.timer !== null && data.loop) return;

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
  // Lookahead 16th-Note Sequencer with Swing, 4-Section Routing & Drift Guard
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
    const barFilter =
      this.mixMode === 'modern' && !this.pausedMuffle
        ? baseBarFilter * this.getIntensityCutoffMultiplier()
        : baseBarFilter;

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

      oscA.type = 'sawtooth';
      this.schedulePitchArticulation(oscA, freq, note, dur, t, { scoopCents: -110, fallCents: -200 });
      oscA.detune.setValueAtTime(oscB ? -12 : 0, t);
      if (oscB) {
        oscB.type = 'sawtooth';
        this.schedulePitchArticulation(oscB, freq, note, dur, t, { scoopCents: -110, fallCents: -200 });
        oscB.detune.setValueAtTime(12, t);
      }

      hpf.type = 'highpass';
      hpf.frequency.setValueAtTime(includeSub ? 125 : 42, t);
      hpf.Q.value = 0.7;

      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(Math.min(1850, 680 * fMod), t);
      filter.frequency.exponentialRampToValueAtTime(Math.max(240, 350 * fMod), t + dur);
      filter.Q.value = 1.5;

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
      // Authentic crisp Sega Genesis YM2612 2-op FM Bass
      if (style === 'slap' || style === 'electro_funk' || style === 'funk_bass') {
        carrier.type = 'sine';
        mod.type = 'sine';
        modRatio = 2.0;
        modGain.gain.setValueAtTime(freq * (accent ? 6.2 : 4.6), t);
        modGain.gain.exponentialRampToValueAtTime(Math.max(4, freq * 0.42), t + 0.08);
        filter.frequency.setValueAtTime(Math.min(5800, freq * 18), t);
        filter.frequency.exponentialRampToValueAtTime(Math.max(240, freq * 4.2), t + 0.095);
        filter.Q.value = 1.4;
      } else if (style === 'acid') {
        carrier.type = 'sawtooth';
        mod.type = 'sine';
        modRatio = 1.0;
        modGain.gain.setValueAtTime(freq * (accent ? 4.2 : 2.8), t);
        modGain.gain.exponentialRampToValueAtTime(Math.max(4, freq * 0.35), t + 0.085);
        filter.frequency.setValueAtTime(accent ? 3600 : 2200, t);
        filter.frequency.exponentialRampToValueAtTime(220, t + Math.min(0.12, dur));
        filter.Q.value = 5.0;
      } else if (style === 'rock' || style === 'picked_rock_bass') {
        carrier.type = 'sawtooth';
        mod.type = 'sine';
        modRatio = 2.0;
        modGain.gain.setValueAtTime(freq * (accent ? 3.8 : 2.9), t);
        modGain.gain.exponentialRampToValueAtTime(Math.max(4, freq * 0.52), t + 0.075);
        filter.frequency.setValueAtTime(2600, t);
        filter.frequency.exponentialRampToValueAtTime(520, t + 0.11);
        filter.Q.value = 1.1;
      } else {
        carrier.type = 'sine';
        mod.type = 'sine';
        modRatio = 1.0;
        modGain.gain.setValueAtTime(freq * (accent ? 4.6 : 3.6), t);
        modGain.gain.exponentialRampToValueAtTime(Math.max(4, freq * 0.55), t + 0.10);
        filter.frequency.setValueAtTime(3200, t);
        filter.frequency.exponentialRampToValueAtTime(480, t + 0.12);
        filter.Q.value = 1.0;
      }
    } else if (style === 'funk_bass') {
      // Groovy Metal Slug / SoR4 Live Finger & Slap Electric Bass!
      const isPop = accent || freq >= 140;
      carrier.type = isPop ? 'sawtooth' : 'triangle';
      mod.type = 'sine';
      modRatio = 2.0;
      const slapAmt = isMuted ? 1.0 : isPop ? 4.4 : 1.7;
      modGain.gain.setValueAtTime(freq * slapAmt, t);
      modGain.gain.exponentialRampToValueAtTime(Math.max(4, freq * 0.28), t + 0.078);
      const cutStart = isMuted
        ? 680
        : Math.min(4600, (isPop ? freq * 18 : 1650) * fMod);
      const cutEnd = isMuted ? 260 : Math.max(240, (isPop ? 680 : 480) * fMod);
      filter.frequency.setValueAtTime(cutStart, t);
      filter.frequency.exponentialRampToValueAtTime(cutEnd, t + Math.min(0.095, dur));
      filter.Q.value = isPop ? 2.1 : 1.4;

      // Woody jazz-bass low-mid resonance (720Hz)
      bodyPeakEq = this.ctx.createBiquadFilter();
      bodyPeakEq.type = 'peaking';
      bodyPeakEq.frequency.setValueAtTime(720, t);
      bodyPeakEq.gain.value = 4.5;
      bodyPeakEq.Q.value = 1.5;
      extraNodes.push(bodyPeakEq);

      // Crisp fret/thumb clank on accented slaps & octave pops!
      if (isPop && !isMuted && this.sidechainGain) {
        this.playTransientNoise(this.sidechainGain, 2400, 2.0, 0.014, peak * 0.24, t);
      }
    } else if (style === 'picked_rock_bass') {
      // Tight P-Bass with sharp pick bite & punchy palm-mutes
      carrier.type = 'sawtooth';
      mod.type = 'sine';
      modRatio = 2.0;
      modGain.gain.setValueAtTime(freq * (isMuted ? 1.4 : accent ? 3.5 : 2.4), t);
      modGain.gain.exponentialRampToValueAtTime(Math.max(4, freq * 0.36), t + 0.068);
      filter.frequency.setValueAtTime(isMuted ? 920 : Math.min(3900, 2750 * fMod), t);
      filter.frequency.exponentialRampToValueAtTime(isMuted ? 320 : Math.max(360, 540 * fMod), t + Math.min(0.10, dur));
      filter.Q.value = 1.6;

      bodyPeakEq = this.ctx.createBiquadFilter();
      bodyPeakEq.type = 'peaking';
      bodyPeakEq.frequency.setValueAtTime(1320, t);
      bodyPeakEq.gain.value = isMuted ? 1.5 : 4.2;
      bodyPeakEq.Q.value = 1.4;
      extraNodes.push(bodyPeakEq);

      if (accent && this.sidechainGain) {
        this.playTransientNoise(this.sidechainGain, 2850, 2.2, 0.010, peak * 0.18, t);
      }
    } else if (style === 'slap' || style === 'electro_funk') {
      carrier.type = 'sawtooth';
      mod.type = 'sine';
      modRatio = 2.0;
      modGain.gain.setValueAtTime(freq * (accent ? 4.4 : 3.4), t);
      modGain.gain.exponentialRampToValueAtTime(Math.max(4, freq * 0.36), t + 0.082);
      filter.frequency.setValueAtTime(Math.min(4600, freq * (accent ? 16 : 12) * fMod), t);
      filter.frequency.exponentialRampToValueAtTime(Math.max(200, freq * 3.1 * fMod), t + 0.095);
      filter.Q.value = 2.0;
    } else if (style === 'acid') {
      carrier.type = 'sawtooth';
      mod.type = 'sine';
      modRatio = 1.0;
      modGain.gain.setValueAtTime(freq * (accent ? 4.2 : 2.8), t);
      modGain.gain.exponentialRampToValueAtTime(Math.max(4, freq * 0.34), t + 0.085);
      filter.frequency.setValueAtTime(Math.min(7200, (accent ? 4900 : 2600) * fMod), t);
      filter.frequency.exponentialRampToValueAtTime(Math.max(165, 210 * fMod), t + Math.min(0.14, dur));
      filter.Q.value = accent ? 9.6 : 6.8;
    } else if (style === 'rock') {
      carrier.type = 'sawtooth';
      mod.type = 'sine';
      modRatio = 2.0;
      modGain.gain.setValueAtTime(freq * (accent ? 3.2 : 2.4), t);
      modGain.gain.exponentialRampToValueAtTime(Math.max(4, freq * 0.42), t + 0.072);
      filter.frequency.setValueAtTime(Math.min(3600, 2450 * fMod), t);
      filter.frequency.exponentialRampToValueAtTime(Math.max(320, 460 * fMod), t + 0.11);
      filter.Q.value = 1.5;
    } else {
      carrier.type = 'sawtooth';
      mod.type = 'sine';
      modRatio = 1.0;
      modGain.gain.setValueAtTime(freq * 2.1, t);
      modGain.gain.exponentialRampToValueAtTime(Math.max(4, freq * 0.25), t + 0.085);
      filter.frequency.setValueAtTime(Math.min(2800, 1750 * fMod), t);
      filter.frequency.exponentialRampToValueAtTime(Math.max(220, 340 * fMod), t + 0.11);
      filter.Q.value = 1.8;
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
        modStart = freq * (note.accent ? 4.0 : 3.4);
        modEnd = freq * 1.1;
        cutStart = 6400;
        cutEnd = 2800;
      } else if (style === 'sax_solo' || style === 'talkbox_lead') {
        carrier.type = 'square';
        attack = 0.012;
        modRatio = style === 'talkbox_lead' ? 1.5 : 1.0;
        modStart = freq * (style === 'talkbox_lead' ? 2.8 : 2.2);
        modEnd = freq * 0.65;
        cutStart = 4800;
        cutEnd = 2100;
      } else if (style === 'bell' || style === 'clean_guitar') {
        carrier.type = style === 'clean_guitar' ? 'triangle' : 'sine';
        attack = 0.004;
        modRatio = style === 'clean_guitar' ? 2.0 : 3.5;
        modStart = freq * (style === 'clean_guitar' ? 2.6 : 4.4);
        modEnd = freq * 0.14;
        cutStart = 7200;
        cutEnd = 2200;
      } else if (style === 'guitar' || style === 'lead_guitar') {
        carrier.type = 'sawtooth';
        attack = 0.006;
        modRatio = 2.0;
        modStart = freq * (note.accent ? 3.4 : 2.8);
        modEnd = freq * 0.75;
        cutStart = note.staccato ? 2200 : 5600;
        cutEnd = note.staccato ? 1100 : 2200;
      } else if (style === 'hero' || style === 'choir_lead') {
        carrier.type = 'square';
        attack = 0.014;
        modRatio = 1.0;
        modStart = freq * 1.6;
        modEnd = freq * 0.35;
        cutStart = 4400;
        cutEnd = 2000;
      } else {
        carrier.type = 'sine';
        attack = 0.008;
        modRatio = 2.0;
        modStart = freq * 3.6;
        modEnd = freq * 1.0;
        cutStart = 6400;
        cutEnd = 2600;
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
    // MODERN v2.1 METAL SLUG BAND + '80s/ALT VOICES (Shared Persistent Buses!)
    // -----------------------------------------------------------------------
    const fMod = barFilter * (note.accent ? 1.12 : 1.0);

    // A. BIG-BAND HORN SECTION (Trumpet + Alto Sax + Trombone -> Shared Horn Bus!)
    if (style === 'horn_section' && this.hornIn) {
      const oscA = this.ctx.createOscillator();
      const oscB = singleOsc ? null : this.ctx.createOscillator();
      const filter = this.ctx.createBiquadFilter();
      const env = this.ctx.createGain();
      const extraNodes: AudioNode[] = [filter];

      oscA.type = 'sawtooth';
      oscA.detune.setValueAtTime(oscB ? -9 : 0, t);

      const pitchOpts = {
        scoopCents: -155,
        defaultScoopCents: -35,
        defaultScoopSec: 0.024,
        fallCents: -340
      };
      this.schedulePitchArticulation(oscA, freq, note, dur, t, pitchOpts);
      if (oscB) {
        oscB.type = 'sawtooth';
        oscB.detune.setValueAtTime(10, t);
        this.schedulePitchArticulation(oscB, freq, note, dur, t, pitchOpts);
      }

      // Optional 3rd octave-down trombone/tenor reinforcement on upper melodies
      let oscSub: OscillatorNode | null = null;
      if (freq >= 330 && !lowCpu && this.activeOscCount < maxOscs - 6) {
        oscSub = this.ctx.createOscillator();
        const subGain = this.ctx.createGain();
        oscSub.type = 'sawtooth';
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

      // Brass filter bloom with crisp sforzando (`!`) bite (closes gently on horn falls!)
      filter.type = 'lowpass';
      filter.Q.value = note.accent ? 1.65 : 1.35;
      filter.frequency.setValueAtTime(Math.max(420, Math.min(10000, (note.accent ? 1150 : 950) * fMod)), t);
      filter.frequency.exponentialRampToValueAtTime(
        Math.min(12000, (note.accent ? 6700 : 5600) * fMod),
        t + Math.min(note.accent ? 0.020 : 0.028, dur * 0.35)
      );
      filter.frequency.exponentialRampToValueAtTime(
        Math.max(700, Math.min(8500, (note.fall ? 950 : 2750) * fMod)),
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

      this.playTransientNoise(this.hornIn, note.accent ? 2650 : 2400, 2.2, 0.022, peak * (note.accent ? 0.28 : 0.19), t);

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

    // B. CRUNCHY OVERDRIVEN ELECTRIC LEAD GUITAR (-> Shared Tube Amp & Cabinet Bus!)
    if (style === 'lead_guitar' && this.guitarLeadIn) {
      const oscA = this.ctx.createOscillator();
      const oscB = singleOsc ? null : this.ctx.createOscillator();
      const toneLpf = this.ctx.createBiquadFilter();
      const env = this.ctx.createGain();
      const extraNodes: AudioNode[] = [toneLpf];

      oscA.type = 'sawtooth';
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
        oscB.type = 'square';
        oscB.detune.setValueAtTime(5, t);
        oscBGain.gain.value = 0.55;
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
        vibGain.gain.linearRampToValueAtTime(17, t + Math.min(dur * 0.68, 0.21));
        vibOsc.connect(vibGain);
        vibGain.connect(oscA.detune);
        if (oscB) vibGain.connect(oscB.detune);
        extraNodes.push(vibGain);
      }

      toneLpf.type = 'lowpass';
      toneLpf.Q.value = note.staccato ? 1.8 : 1.1;
      toneLpf.frequency.setValueAtTime(
        note.staccato ? 1150 : Math.min(9500, 5200 * fMod),
        t
      );
      toneLpf.frequency.exponentialRampToValueAtTime(
        note.staccato ? 580 : Math.max(1200, 2400 * fMod),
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

      const pickGain = peak * (note.slide ? 0.08 : note.staccato ? 0.30 : 0.22);
      this.playTransientNoise(this.guitarLeadIn, 3400, 2.4, 0.012, pickGain, t);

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

    // C. SOULFUL JAZZ-ROCK SOLO SAXOPHONE (-> Shared Horn Bus!)
    if (style === 'sax_solo' && this.hornIn) {
      const oscA = this.ctx.createOscillator();
      const oscB = singleOsc ? null : this.ctx.createOscillator();
      const filter = this.ctx.createBiquadFilter();
      const env = this.ctx.createGain();
      const extraNodes: AudioNode[] = [filter];

      oscA.type = 'square';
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
        oscB.type = 'sawtooth';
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
        vibGain.gain.linearRampToValueAtTime(15, t + Math.min(dur * 0.72, 0.25));
        vibOsc.connect(vibGain);
        vibGain.connect(oscA.detune);
        if (oscB) vibGain.connect(oscB.detune);
        extraNodes.push(vibGain);
      }

      filter.type = 'lowpass';
      filter.Q.value = 1.6;
      filter.frequency.setValueAtTime(Math.max(480, Math.min(6200, 1200 * fMod)), t);
      filter.frequency.exponentialRampToValueAtTime(
        Math.min(7200, 3250 * fMod),
        t + Math.min(0.035, dur * 0.4)
      );
      filter.frequency.exponentialRampToValueAtTime(
        Math.max(650, 1850 * fMod),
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

      this.playTransientNoise(this.hornIn, 1900, 2.0, 0.018, peak * 0.14, t);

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

    // C2. TWRP SPACE-FUNK TALKBOX LEAD (True Parallel-Bandpass 4-Vowel Formant Wah -> Talkbox Bus!)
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

      oscA.type = 'sawtooth';
      oscA.detune.setValueAtTime(oscB ? -5 : 0, t);
      const pitchOpts = {
        scoopCents: -195,
        defaultScoopCents: note.slide ? 0 : -55, // Iconic vocal talkbox bend-in!
        defaultScoopSec: 0.036,
        fallCents: -310
      };
      this.schedulePitchArticulation(oscA, freq, note, dur, t, pitchOpts);
      if (oscB) {
        const oscBGain = this.ctx.createGain();
        oscB.type = 'sawtooth';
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

      // 4-vowel formant cycle ("oo" 420/950, "ow" 640/1150, "aa" 780/1450, "ee" 380/2250 Hz)
      const baseIdx = Math.floor(stepIndex / 2) % 4;
      const v0 = note.scoop ? TALKBOX_VOWELS[0] : note.accent ? TALKBOX_VOWELS[1] : TALKBOX_VOWELS[baseIdx];
      const v1 = note.scoop || note.accent ? TALKBOX_VOWELS[2] : TALKBOX_VOWELS[(baseIdx + 1) % 4];
      const v2 = note.scoop || note.accent ? TALKBOX_VOWELS[3] : TALKBOX_VOWELS[(baseIdx + 2) % 4];
      const midT = t + Math.min(0.062, dur * 0.40);
      const endT = Math.max(midT + 0.018, t + Math.min(0.26, dur));

      f1.type = 'bandpass';
      f1.Q.value = 5.2;
      f1.frequency.setValueAtTime(v0[0], t);
      f1.frequency.exponentialRampToValueAtTime(v1[0], midT);
      f1.frequency.exponentialRampToValueAtTime(v2[0], endT);
      f1Gain.gain.value = 1.0;

      f2.type = 'bandpass';
      f2.Q.value = 6.0;
      f2.frequency.setValueAtTime(v0[1], t);
      f2.frequency.exponentialRampToValueAtTime(v1[1], midT);
      f2.frequency.exponentialRampToValueAtTime(v2[1], endT);
      f2Gain.gain.value = 0.80;

      chestLp.type = 'lowpass';
      chestLp.frequency.setValueAtTime(480, t);
      chestLp.Q.value = 0.8;
      chestGain.gain.value = 0.16;

      // Normalized output gain matching sax_solo / horn_section / lead_guitar (zero compressor slam!)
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

    // C3. SHIMMERING '80s CHORUS-DELAYED CLEAN ELECTRIC GUITAR (-> Persistent Stereo Chorus Bus!)
    if (style === 'clean_guitar') {
      const oscA = this.ctx.createOscillator();
      const oscB = singleOsc ? null : this.ctx.createOscillator();
      const hpf = this.ctx.createBiquadFilter();
      const chime = this.ctx.createBiquadFilter();
      const lpf = this.ctx.createBiquadFilter();
      const env = this.ctx.createGain();
      const extraNodes: AudioNode[] = [hpf, chime, lpf];

      oscA.type = 'triangle';
      oscA.detune.setValueAtTime(oscB ? -10 : 0, t);
      const pitchOpts = {
        scoopCents: -160,
        defaultScoopCents: note.slide ? 0 : 12,
        defaultScoopSec: 0.011,
        fallCents: -240
      };
      this.schedulePitchArticulation(oscA, freq, note, dur, t, pitchOpts);
      if (oscB) {
        const oscBGain = this.ctx.createGain();
        oscB.type = 'sawtooth';
        oscB.detune.setValueAtTime(11, t);
        oscBGain.gain.value = 0.38;
        this.schedulePitchArticulation(oscB, freq, note, dur, t, pitchOpts);
        oscB.connect(oscBGain);
        oscBGain.connect(hpf);
        extraNodes.push(oscBGain);
      }

      hpf.type = 'highpass';
      hpf.frequency.setValueAtTime(220, t);
      hpf.Q.value = 0.7;

      chime.type = 'peaking';
      chime.frequency.setValueAtTime(2450, t);
      chime.gain.value = 3.6;
      chime.Q.value = 1.5;

      lpf.type = 'lowpass';
      lpf.frequency.setValueAtTime(Math.min(8200, 5600 * fMod), t);
      lpf.frequency.exponentialRampToValueAtTime(Math.max(1200, 1850 * fMod), t + Math.min(0.28, dur));
      lpf.Q.value = 0.9;

      const effPeak = peak * (oscB ? 0.94 : 1.22);
      env.gain.setValueAtTime(0.0001, t);
      env.gain.linearRampToValueAtTime(effPeak, t + 0.004);
      env.gain.exponentialRampToValueAtTime(
        Math.max(0.0005, effPeak * 0.54),
        t + Math.min(0.18, dur * 0.65)
      );
      env.gain.exponentialRampToValueAtTime(0.0001, t + dur + tailPad);

      oscA.connect(hpf);
      hpf.connect(chime);
      chime.connect(lpf);
      lpf.connect(env);
      const cleanup = this.chorusIn
        ? this.routeToSharedBus(env, this.chorusIn, pan, extraNodes)
        : [...this.routeMusicVoice(env, pan, false, 0.42, 0.44), ...extraNodes];

      const pickDest = this.chorusIn ?? this.musicDryGain;
      if (pickDest) {
        this.playTransientNoise(pickDest, 3600, 2.2, 0.010, peak * 0.14, t);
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

    // D. LEGACY MODERN LEAD STYLES (brass, supersaw, trance, guitar, hero, choir_lead, bell, synth)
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
      oscA.type = 'sawtooth';
      if (oscB) oscB.type = 'sawtooth';
      detuneCents = 11;
      attack = 0.024;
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
      oscA.type = 'sawtooth';
      if (oscB) oscB.type = 'sawtooth';
      detuneCents = 15;
      attack = 0.011;
      cutoffStart = 6800;
      cutoffEnd = 2500;
      filterQ = 2.0;
      reverbSend = 0.36;
      delaySend = 0.34;
      useThirdUnison = true;
    } else if (style === 'guitar') {
      oscA.type = 'sawtooth';
      if (oscB) oscB.type = 'square';
      detuneCents = 8;
      attack = 0.006;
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
      oscA.type = 'sawtooth';
      if (oscB) oscB.type = 'triangle';
      detuneCents = 7;
      attack = 0.018;
      cutoffStart = 2100;
      cutoffPeak = 4400;
      cutoffPeakTime = 0.026;
      cutoffEnd = 1850;
      filterQ = 1.2;
      reverbSend = 0.36;
      delaySend = 0.26;
    } else if (style === 'choir_lead') {
      oscA.type = 'sawtooth';
      if (oscB) oscB.type = 'triangle';
      detuneCents = 11;
      attack = 0.058;
      cutoffStart = 2300;
      cutoffEnd = 1550;
      filterQ = 1.2;
      formantPeakingHz = 820;
      formantPeakingDb = 6.5;
      formantPeakingQ = 2.1;
      reverbSend = 0.54;
      delaySend = 0.34;
    } else if (style === 'bell') {
      oscA.type = 'sine';
      if (oscB) oscB.type = 'triangle';
      detuneCents = 4;
      attack = 0.004;
      useFmMod = !singleOsc;
      modRatio = 3.5;
      modStart = freq * 2.6;
      modEnd = freq * 0.08;
      cutoffStart = 7600;
      cutoffEnd = 2400;
      filterQ = 0.9;
      reverbSend = 0.44;
      delaySend = 0.38;
    } else {
      oscA.type = 'sawtooth';
      if (oscB) oscB.type = 'square';
      detuneCents = 9;
      attack = 0.009;
      useFmMod = !singleOsc;
      modRatio = 2.0;
      modStart = freq * 0.85;
      modEnd = freq * 0.12;
      cutoffStart = 4800;
      cutoffEnd = 2050;
      filterQ = 1.3;
      reverbSend = 0.28;
      delaySend = 0.28;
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
      oscC.type = 'sawtooth';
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
        osc.type = idx % 2 === 0 ? 'triangle' : 'sine';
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
        percEnv.gain.linearRampToValueAtTime(groupPeak * 0.28, t + 0.003);
        percEnv.gain.exponentialRampToValueAtTime(0.0001, t + 0.052);
        perc.connect(percEnv);
        percEnv.connect(this.rotaryIn);
        this.trackSource(perc, [percEnv]);
        perc.start(t);
        perc.stop(t + 0.065);
        this.playTransientNoise(this.rotaryIn, 3200, 2.2, 0.010, groupPeak * 0.22, t);
      }
      return;
    }

    // -----------------------------------------------------------------------
    // 3. CRUNCHY STRUMMED RHYTHM GUITAR (-> Shared Marshall Crunch Amp Bus!)
    //    Per-string 5.5ms strum stagger with click-free per-string ramps!
    // -----------------------------------------------------------------------
    if (style === 'rhythm_guitar' && modern && this.guitarRhythmIn) {
      const strumNotes = notes.slice(0, 3);
      const isFunkSkank = steps <= 2;
      const effDur = isFunkSkank ? Math.min(dur, 0.155) : Math.min(dur, 0.34);
      const stopAt = t + effDur + (lowCpu ? 0.015 : 0.04);

      const filter = this.ctx.createBiquadFilter();
      const env = this.ctx.createGain();
      const extraNodes: AudioNode[] = [filter];
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(Math.min(6800, (isFunkSkank ? 4100 : 3400) * fMod), t);
      filter.frequency.exponentialRampToValueAtTime(Math.max(850, 1450 * fMod), t + effDur);
      filter.Q.value = isFunkSkank ? 1.8 : 1.2;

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
        osc.type = 'sawtooth';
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

      this.playTransientNoise(this.guitarRhythmIn, 2900, 2.0, 0.012, groupPeak * 0.24, t);
      return;
    }

    // -----------------------------------------------------------------------
    // 4. BIG-BAND HORN STABS (-> Shared Horn Bus!)
    // -----------------------------------------------------------------------
    if (style === 'horn_stabs' && modern && this.hornIn) {
      const effDur = Math.min(dur, 0.24);
      const stopAt = t + effDur + (lowCpu ? 0.015 : 0.04);

      const filter = this.ctx.createBiquadFilter();
      const env = this.ctx.createGain();
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(Math.max(480, 1150 * fMod), t);
      filter.frequency.exponentialRampToValueAtTime(Math.min(9200, 5200 * fMod), t + 0.024);
      filter.frequency.exponentialRampToValueAtTime(Math.max(900, 2100 * fMod), t + effDur);
      filter.Q.value = 1.4;

      const groupPeak = (peak * 1.12) / Math.sqrt(notes.length);
      env.gain.setValueAtTime(0.0001, t);
      env.gain.linearRampToValueAtTime(groupPeak, t + 0.014);
      env.gain.exponentialRampToValueAtTime(0.0001, t + effDur + (lowCpu ? 0.010 : 0.024));

      filter.connect(env);
      const cleanup = this.routeToSharedBus(env, this.hornIn, 0, [filter]);

      notes.forEach((hz, idx) => {
        if (!this.ctx) return;
        const osc = this.ctx.createOscillator();
        osc.type = 'sawtooth';
        const scoopHz = Math.max(24, hz * Math.pow(2, -25 / 1200));
        osc.frequency.setValueAtTime(scoopHz, t);
        osc.frequency.exponentialRampToValueAtTime(hz, t + 0.018);
        osc.detune.setValueAtTime((idx - (notes.length - 1) * 0.5) * 9, t);
        osc.connect(filter);
        this.trackSource(osc, idx === 0 ? cleanup : undefined);
        osc.start(t);
        osc.stop(stopAt);
      });

      this.playTransientNoise(this.hornIn, 2300, 2.0, 0.018, groupPeak * 0.20, t);
      return;
    }

    // -----------------------------------------------------------------------
    // 4b. PET SHOP BOYS FAIRLIGHT ORCHESTRA HIT (Dramatic Brass+String+Timpani Stab!)
    // -----------------------------------------------------------------------
    if (style === 'orch_hit' && modern && this.hornIn) {
      const effDur = Math.min(Math.max(dur, 0.20), 0.34);
      const stopAt = t + effDur + (lowCpu ? 0.015 : 0.045);

      const filter = this.ctx.createBiquadFilter();
      const env = this.ctx.createGain();
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(Math.min(10200, 6400 * fMod), t);
      filter.frequency.exponentialRampToValueAtTime(Math.max(1150, 2050 * fMod), t + effDur);
      filter.Q.value = 1.45;

      const groupPeak = (peak * 0.92) / Math.sqrt(notes.length);
      env.gain.setValueAtTime(0.0001, t);
      env.gain.linearRampToValueAtTime(groupPeak, t + 0.006);
      env.gain.exponentialRampToValueAtTime(0.0001, t + effDur + (lowCpu ? 0.012 : 0.032));

      filter.connect(env);
      const cleanup = this.routeToSharedBus(env, this.hornIn, 0, [filter]);

      notes.forEach((hz, idx) => {
        if (!this.ctx) return;
        const osc = this.ctx.createOscillator();
        osc.type = 'sawtooth';
        // Fairlight-style high-register octave sting on top voice for big symphonic drama
        const pitch = idx === notes.length - 1 && hz < 440 ? hz * 2.0 : hz;
        osc.frequency.setValueAtTime(pitch, t);
        osc.detune.setValueAtTime((idx - (notes.length - 1) * 0.5) * 14, t);
        osc.connect(filter);
        this.trackSource(osc, idx === 0 ? cleanup : undefined);
        osc.start(t);
        osc.stop(stopAt);
      });

      // Balanced orchestral timpani punch on Normal mode (trimmed from 1.15 -> 0.52 to prevent clipping!)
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
        const tClean = this.routeMusicVoice(tEnv, 0, false, 0.28, 0);
        this.trackSource(timp, tClean);
        timp.start(t);
        timp.stop(t + 0.11);
      }
      this.playTransientNoise(this.hornIn, 3200, 1.5, 0.022, groupPeak * 0.22, t);
      return;
    }

    // -----------------------------------------------------------------------
    // 5. CLASSIC 16-BIT FALLBACK & EXISTING MODERN CHORD STYLES
    // -----------------------------------------------------------------------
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

    if (style === 'house' || (!modern && style === 'rhodes_ep')) {
      oscType = modern ? 'sawtooth' : 'triangle';
      effDur = Math.min(dur, style === 'rhodes_ep' ? 0.34 : 0.25);
      attack = 0.006;
      cutoffStart = 3500;
      cutoffEnd = 960;
      filterQ = 1.4;
      reverbSend = 0.28;
      delaySend = 0.14;
    } else if (style === 'rave' || (!modern && (style === 'horn_stabs' || style === 'orch_hit'))) {
      oscType = 'sawtooth';
      effDur = Math.min(dur, 0.19);
      attack = 0.006;
      cutoffStart = 4300;
      cutoffEnd = 1200;
      filterQ = 2.0;
      reverbSend = 0.28;
      delaySend = 0.18;
    } else if (style === 'power_chords' || (!modern && style === 'rhythm_guitar')) {
      oscType = 'sawtooth';
      effDur = Math.min(dur, 0.30);
      attack = 0.006;
      cutoffStart = 3100;
      cutoffEnd = 1020;
      filterQ = 1.8;
      reverbSend = 0.22;
      delaySend = 0.06;
      detuneSpread = modern ? 11 : 4;
    } else if (style === 'organ' || (!modern && style === 'hammond_organ')) {
      oscType = modern ? 'sawtooth' : 'square';
      attack = 0.015;
      releaseTail = modern && !lowCpu ? 0.07 : 0.016;
      cutoffStart = 2500;
      cutoffEnd = 1950;
      filterQ = 0.85;
      reverbSend = 0.46;
      delaySend = 0.10;
    } else if (style === 'strings') {
      oscType = 'sawtooth';
      attack = modern ? Math.min(0.085, effDur * 0.26) : 0.030;
      releaseTail = modern && !lowCpu ? 0.13 : 0.018;
      cutoffStart = modern ? 2450 : 2100;
      cutoffEnd = modern ? 1600 : 1400;
      filterQ = 0.9;
      reverbSend = 0.44;
      delaySend = 0.10;
      detuneSpread = modern ? 11 : 4;
    } else if (style === 'choir_pad') {
      oscType = modern ? 'sawtooth' : 'square';
      attack = modern ? Math.min(0.12, effDur * 0.35) : 0.04;
      releaseTail = modern && !lowCpu ? 0.14 : 0.018;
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
      releaseTail = modern && !lowCpu ? 0.12 : 0.018;
      cutoffStart = modern ? 1950 : 1850;
      cutoffEnd = modern ? 1200 : 1150;
      filterQ = 0.85;
      reverbSend = 0.44;
      delaySend = 0.14;
      detuneSpread = modern ? 10 : 3;
    } else {
      oscType = modern ? 'sawtooth' : 'square';
      effDur = Math.min(dur, 0.26);
      cutoffStart = 2900;
      cutoffEnd = 980;
      filterQ = 1.2;
      reverbSend = 0.26;
      delaySend = 0.12;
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
      filter.frequency.setValueAtTime(Math.min(10000, cutoffStart * fMod), t);
      filter.frequency.exponentialRampToValueAtTime(
        Math.max(260, Math.min(8000, cutoffEnd * fMod)),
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
        formant.gain.value = 5.5;
        formant.Q.value = 2.0;
        filter.connect(formant);
        formant.connect(env);
        extra.push(formant);
      } else {
        filter.connect(env);
      }

      const cleanup = this.routeMusicVoice(env, pan, true, reverbSend, delaySend);
      if (modern && style === 'strings' && this.chorusIn) {
        const cSend = this.ctx.createGain();
        cSend.gain.value = 0.42;
        env.connect(cSend);
        cSend.connect(this.chorusIn);
        cleanup.push(cSend);
      }
      cleanup.push(...extra);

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

    // 1. Staccato Secondary Horn Riff (-> Shared Horn Bus)
    if (style === 'brass_riff' && modern && this.hornIn) {
      const osc = this.ctx.createOscillator();
      const filter = this.ctx.createBiquadFilter();
      const env = this.ctx.createGain();
      const effDur = Math.min(dur, 0.13);

      osc.type = 'sawtooth';
      this.schedulePitchArticulation(osc, freq, note, effDur, t, {
        defaultScoopCents: -25,
        defaultScoopSec: 0.016
      });
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(Math.min(8200, 4400 * fMod), t);
      filter.frequency.exponentialRampToValueAtTime(Math.max(800, 1600 * fMod), t + effDur);
      filter.Q.value = 1.4;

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

      osc.type = 'sawtooth';
      this.schedulePitchArticulation(osc, freq, note, effDur, t);

      wah.type = 'bandpass';
      wah.frequency.setValueAtTime(Math.min(5800, 2350 * fMod), t);
      wah.frequency.exponentialRampToValueAtTime(Math.max(480, 740 * fMod), t + effDur);
      wah.Q.value = 3.2;

      env.gain.setValueAtTime(0.0001, t);
      env.gain.linearRampToValueAtTime(peak * 1.18, t + 0.003);
      env.gain.exponentialRampToValueAtTime(0.0001, t + effDur);

      osc.connect(wah);
      wah.connect(env);
      const pan = stepIndex % 2 === 0 ? -0.38 : 0.38;
      const cleanup = this.routeMusicVoice(env, pan, true, 0.16, 0.24);
      cleanup.push(wah);
      this.trackSource(osc, cleanup);
      osc.start(t);
      osc.stop(t + effDur + 0.02);
      return;
    }

    // 3. Glossy Rhodes Upper Piano Comp Sparkles
    if (style === 'piano_comp' && modern && this.rotaryIn) {
      const osc = this.ctx.createOscillator();
      const filter = this.ctx.createBiquadFilter();
      const env = this.ctx.createGain();
      const effDur = Math.max(0.10, dur);

      osc.type = 'triangle';
      this.schedulePitchArticulation(osc, freq, note, effDur, t);
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(Math.min(6400, 3600 * fMod), t);
      filter.frequency.exponentialRampToValueAtTime(1100, t + effDur);
      filter.Q.value = 0.9;

      env.gain.setValueAtTime(0.0001, t);
      env.gain.linearRampToValueAtTime(peak * 1.12, t + 0.004);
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

    // 3b. Delayed Shimmering Clean Chorus Guitar Arpeggio (-> Persistent Stereo Chorus Bus!)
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

      // Warm JC-120 triangle carrier + soft -10c body + pick transient (replacing raw single sawtooth!)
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
      hpf.frequency.setValueAtTime(240, t);
      hpf.Q.value = 0.7;

      lpf.type = 'lowpass';
      lpf.frequency.setValueAtTime(Math.min(7600, 4800 * fMod), t);
      lpf.frequency.exponentialRampToValueAtTime(Math.max(950, 1450 * fMod), t + effDur);
      lpf.Q.value = 1.1;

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
        : [...this.routeMusicVoice(env, pan, true, 0.40, 0.48), ...extraNodes];

      const pickDest = this.chorusIn ?? this.musicDryGain;
      if (pickDest) {
        this.playTransientNoise(pickDest, 3600, 2.2, 0.009, peak * 0.16, t);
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

    let cutoffStart = 4200;
    let cutoffEnd = 700;
    let q = 1.4;
    let reverbSend = 0.28;
    let delaySend = 0.42;

    if (style === 'harp' || style === 'piano_comp' || style === 'clean_guitar_arp') {
      osc.type = 'triangle';
      cutoffStart = 5200;
      cutoffEnd = 1200;
      reverbSend = 0.42;
      delaySend = 0.38;
    } else if (style === 'acid_seq') {
      osc.type = 'sawtooth';
      cutoffStart = note.accent ? 5400 : 4400;
      cutoffEnd = 420;
      q = modern ? (note.accent ? 6.8 : 5.2) : 1.5;
      reverbSend = 0.22;
      delaySend = 0.34;
    } else if (style === 'bell_sparkle') {
      osc.type = 'sine';
      cutoffStart = 7200;
      cutoffEnd = 2200;
      reverbSend = 0.46;
      delaySend = 0.44;
    } else if (style === 'counter_lead' || style === 'brass_riff') {
      osc.type = modern ? 'sawtooth' : 'square';
      cutoffStart = 3800;
      cutoffEnd = 1100;
      q = 1.6;
      reverbSend = 0.30;
      delaySend = 0.26;
    } else {
      osc.type = modern ? 'sawtooth' : 'square';
      cutoffStart = 3900;
      cutoffEnd = 640;
      q = 1.8;
      reverbSend = 0.28;
      delaySend = 0.42;
    }

    this.schedulePitchArticulation(osc, freq, note, dur, t);
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(Math.min(11000, cutoffStart * fMod), t);
    filter.frequency.exponentialRampToValueAtTime(
      Math.max(260, cutoffEnd * fMod),
      t + Math.min(0.09, dur)
    );
    filter.Q.value = q;

    const useAcidArp = modern && style === 'acid_seq' && this.acidDriveIn !== null;
    const effPeak = useAcidArp
      ? peak * 0.88
      : modern && osc.type === 'sawtooth'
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
    o1.type = 'square';
    o1.frequency.setValueAtTime(545, time);
    o1.connect(bp);

    let o2: OscillatorNode | null = null;
    if (!this.isLowCpu() && this.activeOscCount < this.getMaxMusicOscs() - 3) {
      o2 = this.ctx.createOscillator();
      o2.type = 'square';
      o2.frequency.setValueAtTime(815, time);
      o2.connect(bp);
    }

    bp.connect(env);
    const cleanup = this.routeMusicVoice(env, modern ? 0.26 : 0, false, 0.20, 0, true);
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

  /** Driving rock brass ride-bell ping (`w`). */
  private playRideBell(time: number, peak: number): void {
    if (!this.ctx || !this.noiseBuffer) return;
    const modern = this.mixMode === 'modern';

    // Shimmer noise wash
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const hp = this.ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.setValueAtTime(7600, time);
    const nEnv = this.ctx.createGain();
    nEnv.gain.setValueAtTime(0.0001, time);
    nEnv.gain.linearRampToValueAtTime(peak * 0.58, time + 0.002);
    nEnv.gain.exponentialRampToValueAtTime(0.0001, time + 0.105);
    src.connect(hp);
    hp.connect(nEnv);
    const nClean = this.routeMusicVoice(nEnv, modern ? 0.34 : 0, false, 0.22, 0, true);
    nClean.push(hp);
    this.trackSource(src, nClean);
    src.start(time);
    src.stop(time + 0.12);

    // Metallic brass bell ping (skipped under heavy lowCpu load)
    if (modern && !this.isLowCpu() && this.activeOscCount < this.getMaxMusicOscs() - 4) {
      const m1 = this.ctx.createOscillator();
      const m2 = this.ctx.createOscillator();
      const fmGain = this.ctx.createGain();
      const bp = this.ctx.createBiquadFilter();
      const bEnv = this.ctx.createGain();
      m1.type = 'triangle';
      m2.type = 'square';
      m1.frequency.setValueAtTime(420, time);
      m2.frequency.setValueAtTime(608, time);
      fmGain.gain.setValueAtTime(680, time);
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(3600, time);
      bp.Q.value = 3.0;
      bEnv.gain.setValueAtTime(0.0001, time);
      bEnv.gain.linearRampToValueAtTime(peak * 0.65, time + 0.002);
      bEnv.gain.exponentialRampToValueAtTime(0.0001, time + 0.095);
      m2.connect(fmGain);
      fmGain.connect(m1.frequency);
      m1.connect(bp);
      bp.connect(bEnv);
      const bClean = this.routeMusicVoice(bEnv, 0.34, false, 0.20, 0, true);
      bClean.push(fmGain, bp);
      this.trackSource(m1, bClean);
      this.trackSource(m2);
      m1.start(time);
      m2.start(time);
      m1.stop(time + 0.11);
      m2.stop(time + 0.11);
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
    cleanup.push(filter);
    this.trackSource(src, cleanup);
    src.start(time);
    src.stop(time + dur + 0.015);

    if (modern && open && !this.isLowCpu() && this.activeOscCount < maxOscs - 5) {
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
      mCleanup.push(fmGain, hpf);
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

  /** Dual-band shimmering bronze crash cymbal from 1 noise BufferSource (Pi-safe!). */
  private playCrash(time: number, peak: number): void {
    if (!this.ctx || !this.noiseBuffer) return;
    const modern = this.mixMode === 'modern';
    const dur = modern ? 0.60 : 0.38;

    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const env = this.ctx.createGain();
    const extra: AudioNode[] = [];

    if (modern) {
      const bodyBp = this.ctx.createBiquadFilter();
      bodyBp.type = 'bandpass';
      bodyBp.frequency.setValueAtTime(3800, time);
      bodyBp.Q.value = 1.2;

      const airHp = this.ctx.createBiquadFilter();
      airHp.type = 'highpass';
      airHp.frequency.setValueAtTime(6800, time);

      src.connect(bodyBp);
      src.connect(airHp);
      bodyBp.connect(env);
      airHp.connect(env);
      extra.push(bodyBp, airHp);
    } else {
      const filter = this.ctx.createBiquadFilter();
      filter.type = 'highpass';
      filter.frequency.setValueAtTime(4800, time);
      src.connect(filter);
      filter.connect(env);
      extra.push(filter);
    }

    env.gain.setValueAtTime(0.0001, time);
    env.gain.linearRampToValueAtTime(peak * (modern ? 0.78 : 1.0), time + 0.004);
    env.gain.exponentialRampToValueAtTime(0.0001, time + dur);

    const cleanup = this.routeMusicVoice(env, 0.34, false, 0.36, 0.10, true);
    cleanup.push(...extra);
    this.trackSource(src, cleanup);
    src.start(time);
    src.stop(time + dur + 0.03);
  }
}

export const fmSynth = new FmSynthEngine();
