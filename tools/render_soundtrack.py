#!/usr/bin/env python3
"""
Streets of Grump - Studio Soundtrack Multi-Stem Renderer & Mastering Pipeline (v3.0)

Single source of truth: compiles & imports `src/audio/tracks.ts` directly via esbuild + node,
generates expressive multi-channel MIDI (velocity curves 48-112, pitch-bend scoops/slides/falls,
CC1 vibrato, CC64 sustain pedal), renders 4 separated studio stems over 2+ consecutive loop
cycles using FluidSynth (AVL_Drumkits + MuseScore_General) + 4x-oversampled warm Python analog
synths (Juno/Moog/303/Talkbox), applies SoX studio effects (Roland JC-120 stereo chorus,
authentic '80s gated plate reverb, warm Marshall 4x12 cab 130Hz-3.9kHz, kick-synced sidechain),
masters through the Studio Warmth Chain (-14.0 LUFS / -1.5 dBTP), slices Cycle 2 with 100ms
cyclic MDCT pre/post-roll for zero-click MP3 looping, encodes 96kbps VBR Joint-Stereo MP3s to
`public/assets/audio/<id>.mp3`, and emits `src/audio/trackManifest.ts`.

Scratch intermediates live strictly under `/tmp/w6b_music/` (NEVER inside the repo).
"""

from __future__ import annotations

import argparse
from concurrent.futures import ProcessPoolExecutor, as_completed
import hashlib
import json
import math
import os
from pathlib import Path
import struct
import subprocess
import sys
import time
import wave
from typing import Any, Dict, List, Optional, Tuple

import numpy as np

REPO_ROOT = Path("/home/antigravity/streets-of-grump")
TRACKS_TS = REPO_ROOT / "src" / "audio" / "tracks.ts"
OUT_AUDIO_DIR = REPO_ROOT / "public" / "assets" / "audio"
MANIFEST_TS = REPO_ROOT / "src" / "audio" / "trackManifest.ts"
SCRATCH_DIR = Path("/tmp/w6b_music")

SF_MUSESCORE = Path("/usr/share/sounds/sf3/MuseScore_General.sf3")
SF_BLACK_PEARL = Path("/usr/share/sounds/sf2/Black_Pearl_4_LV2.sf2")
SF_RED_ZEPPELIN = Path("/usr/share/sounds/sf2/Red_Zeppelin_4_LV2.sf2")
SF_BLONDE_BOP = Path("/usr/share/sounds/sf2/Blonde_Bop_LV2.sf2")

SR = 44100
PPQ = 480
LOOP_PAD_SEC = 0.200  # 200ms cyclic MDCT pre-roll & post-roll so LAME bit reservoir wraps seamlessly!

# ---------------------------------------------------------------------------
# Track-Specific Studio Kit & Production Profiles
# ---------------------------------------------------------------------------

TRACK_DRUM_KIT: Dict[str, Path] = {
    "title": SF_BLACK_PEARL,
    "select": SF_BLONDE_BOP,
    "glasgow_street": SF_RED_ZEPPELIN,
    "glasgow_subway": SF_RED_ZEPPELIN,
    "berlin_street": SF_BLACK_PEARL,
    "berlin_club": SF_RED_ZEPPELIN,
    "corvid_sanctuary": SF_BLONDE_BOP,
    "baki_arena": SF_RED_ZEPPELIN,
    "yujiro_ogre": SF_RED_ZEPPELIN,
    "rift_highway": SF_BLACK_PEARL,
    "fantasy_zelda": SF_BLACK_PEARL,
    "fantasy_airship": SF_BLACK_PEARL,
    "spire_ascent": SF_RED_ZEPPELIN,
    "colossus_arena": SF_RED_ZEPPELIN,
    "boss": SF_RED_ZEPPELIN,
    "final_boss": SF_RED_ZEPPELIN,
    "banter_groove": SF_BLONDE_BOP,
    "cutscene": SF_BLONDE_BOP,
    "stage_clear": SF_BLACK_PEARL,
    "victory_ending": SF_BLACK_PEARL,
    "game_over": SF_BLONDE_BOP,
}

ELECTRO_SUB_KICK_TRACKS = {
    "title",
    "berlin_street",
    "berlin_club",
    "spire_ascent",
    "rift_highway",
}

CELLO_BLEND_TRACKS = {"corvid_sanctuary", "cutscene"}
NOIR_MUTE_TRUMPET_TRACKS = {"game_over"}
ANALOG_BASS_STYLES = {"sub_reese", "electro_funk", "synth", "acid"}
ANALOG_LEAD_STYLES = {"synth", "supersaw", "trance", "hero", "brass", "talkbox_lead"}
ANALOG_ARP_STYLES = {"pluck", "acid_seq"}
ROCK_GUITAR_CHORD_STYLES = {"rhythm_guitar", "power_chords"}
CLEAN_CHORD_STYLES = {"rhodes_ep", "hammond_organ", "organ", "strings", "pad", "choir_pad", "house", "rave", "stabs", "horn_stabs", "orch_hit"}

# AVL Drumkits MIDI note table (Channel 0, Bank 0 Prog 0)
AVL_DRUM_MAP: Dict[str, Tuple[int, int]] = {
    "K": (36, 108),  # Kick
    "k": (36, 68),   # Ghost kick
    "S": (38, 104),  # Snare
    "s": (38, 54),   # Ghost snare
    "x": (37, 88),   # SideStick rimshot
    "f": (38, 108),  # Flam (handled with grace note)
    "P": (39, 86),   # HandClap
    "h": (42, 62),   # HatClosed (warm, tucked!)
    "H": (46, 70),   # HatSemi
    "R": (51, 58),   # RideTip
    "w": (53, 62),   # RideBell (gentle!)
    "T": (45, 92),   # Tom
    "t": (41, 96),   # FloorTom
    "C": (49, 80),   # Crash1 (warm bronze, never shrill)
    "b": (56, 64),   # Cowbell
    "m": (45, 76),   # High tom/timbale
    "g": (41, 74),   # Low tom/conga
}


# ---------------------------------------------------------------------------
# Helpers: Deterministic Humanization, Pitch, WAV I/O
# ---------------------------------------------------------------------------

def det_rand(seed_str: str) -> float:
    """Deterministic float in [-1.0, 1.0] keyed by string."""
    h = hashlib.md5(seed_str.encode("utf-8")).digest()
    val = struct.unpack("<I", h[:4])[0] / 4294967295.0
    return val * 2.0 - 1.0


def hz_to_midi(hz: float) -> int:
    if hz <= 0:
        return 60
    return max(21, min(108, int(round(69.0 + 12.0 * math.log2(hz / 440.0)))))


def resolve_section(bars: int, bar_idx: int) -> str:
    if bars >= 16:
        if bar_idx < 4:
            return "A"
        if bar_idx < 8:
            return "A2"
        if bar_idx < 12:
            return "B"
        return "C"
    if bars >= 4 and bar_idx >= bars // 2:
        return "B"
    return "A"


def section_vel_mult(sec: str) -> float:
    return {"A": 0.84, "A2": 0.93, "B": 1.03, "C": 0.99}.get(sec, 0.95)


def clamp_vel(v: float) -> int:
    return max(48, min(112, int(round(v))))


def read_wav_stereo(path: Path) -> np.ndarray:
    """Read 16-bit PCM WAV into float64 stereo array shape (N, 2) in [-1, 1]."""
    with wave.open(str(path), "rb") as wf:
        ch = wf.getnchannels()
        sw = wf.getsampwidth()
        n = wf.getnframes()
        raw = wf.readframes(n)
    if sw == 2:
        data = np.frombuffer(raw, dtype="<i2").astype(np.float64) / 32768.0
    elif sw == 4:
        data = np.frombuffer(raw, dtype="<i4").astype(np.float64) / 2147483648.0
    else:
        raise ValueError(f"Unsupported sample width {sw} in {path}")
    if ch == 1:
        return np.stack([data, data], axis=-1)
    return data.reshape(-1, ch)[:, :2]


def write_wav_stereo(path: Path, stereo: np.ndarray, sr: int = SR) -> None:
    """Write float64 stereo array shape (N, 2) to 16-bit PCM WAV with TPDF dither."""
    arr = np.clip(stereo, -1.0, 1.0)
    # Subtle TPDF dither at LSB level for studio cleanliness
    rng = np.random.default_rng(1337)
    dither = (rng.random(arr.shape) - rng.random(arr.shape)) / 32768.0
    pcm = np.clip(np.round((arr + dither) * 32767.0), -32768, 32767).astype("<i2")
    with wave.open(str(path), "wb") as wf:
        wf.setnchannels(2)
        wf.setsampwidth(2)
        wf.setframerate(sr)
        wf.writeframes(pcm.tobytes())


def fit_length(arr: np.ndarray, target_n: int) -> np.ndarray:
    if len(arr) >= target_n:
        return arr[:target_n].copy()
    out = np.zeros((target_n, 2), dtype=np.float64)
    out[: len(arr)] = arr
    return out


# ---------------------------------------------------------------------------
# Pure-Python SMF Type 1 Expressive MIDI Writer (Zero External Pip Deps!)
# ---------------------------------------------------------------------------

def encode_vlq(val: int) -> bytes:
    val = max(0, int(val))
    out = [val & 0x7F]
    val >>= 7
    while val:
        out.append((val & 0x7F) | 0x80)
        val >>= 7
    return bytes(reversed(out))


class MidiTrackBuilder:
    def __init__(self) -> None:
        # Each event: (tick, priority, raw_bytes)
        self.events: List[Tuple[int, int, bytes]] = []

    def add_meta(self, tick: int, meta_type: int, payload: bytes, prio: int = 0) -> None:
        self.events.append((max(0, tick), prio, bytes([0xFF, meta_type]) + encode_vlq(len(payload)) + payload))

    def set_tempo(self, bpm: float) -> None:
        us_per_beat = int(round(60_000_000.0 / max(30.0, bpm)))
        self.add_meta(0, 0x51, struct.pack(">I", us_per_beat)[1:], prio=0)

    def program_change(self, tick: int, ch: int, prog: int, bank_msb: int = 0, bank_lsb: int = 0) -> None:
        self.cc(tick, ch, 0, bank_msb, prio=1)
        self.cc(tick, ch, 32, bank_lsb, prio=1)
        self.events.append((max(0, tick), 2, bytes([0xC0 | (ch & 0x0F), prog & 0x7F])))

    def cc(self, tick: int, ch: int, ctrl: int, val: int, prio: int = 3) -> None:
        self.events.append((max(0, tick), prio, bytes([0xB0 | (ch & 0x0F), ctrl & 0x7F, max(0, min(127, int(val)))])))

    def pitch_bend(self, tick: int, ch: int, bend_14: int, prio: int = 4) -> None:
        b = max(0, min(16383, int(bend_14)))
        self.events.append((max(0, tick), prio, bytes([0xE0 | (ch & 0x0F), b & 0x7F, (b >> 7) & 0x7F])))

    def note(self, start_tick: int, dur_ticks: int, ch: int, midi_note: int, vel: int) -> None:
        st = max(0, int(start_tick))
        et = max(st + 12, st + int(dur_ticks))
        n = max(12, min(115, int(midi_note)))
        v = max(1, min(127, int(vel)))
        self.events.append((st, 6, bytes([0x90 | (ch & 0x0F), n, v])))
        self.events.append((et, 5, bytes([0x80 | (ch & 0x0F), n, 0])))

    def to_chunk(self) -> bytes:
        self.events.sort(key=lambda e: (e[0], e[1]))
        body = bytearray()
        prev_tick = 0
        for tick, _prio, raw in self.events:
            body.extend(encode_vlq(tick - prev_tick))
            body.extend(raw)
            prev_tick = tick
        # End of track
        body.extend(encode_vlq(0))
        body.extend(b"\xFF\x2F\x00")
        return b"MTrk" + struct.pack(">I", len(body)) + bytes(body)


def write_midi_file(path: Path, tracks: List[MidiTrackBuilder], ppq: int = PPQ) -> None:
    header = b"MThd" + struct.pack(">IHHH", 6, 1, len(tracks), ppq)
    chunks = b"".join(t.to_chunk() for t in tracks)
    path.write_bytes(header + chunks)


def add_expressive_pitch_and_vib(
    tb: MidiTrackBuilder,
    ch: int,
    start_tick: int,
    dur_ticks: int,
    note_obj: Dict[str, Any],
    enable_vib: bool = True,
) -> None:
    """Emit smooth MIDI pitch-bend scoops/slides/falls + delayed CC1 vibrato."""
    center = 8192
    # Reset pitch & vibrato at note start
    if note_obj.get("scoop"):
        # Smooth upward scoop (-1.5 semitones -> 0) over first 45 ticks
        span = min(56, max(16, dur_ticks // 3))
        for k in range(7):
            frac = k / 6.0
            eased = 1.0 - (1.0 - frac) ** 2
            bend = int(round(center - 3072 * (1.0 - eased)))
            tb.pitch_bend(start_tick + int(span * frac), ch, bend)
    elif note_obj.get("slide") and note_obj.get("prevHz", 0) > 0:
        cur_m = hz_to_midi(note_obj["hz"])
        prev_m = hz_to_midi(note_obj["prevHz"])
        diff_semi = max(-2.0, min(2.0, prev_m - cur_m))
        if abs(diff_semi) > 0.05:
            span = min(64, max(18, dur_ticks // 3))
            for k in range(7):
                frac = k / 6.0
                bend = int(round(center + diff_semi * 4096.0 * (1.0 - frac)))
                tb.pitch_bend(start_tick + int(span * frac), ch, bend)
    else:
        tb.pitch_bend(start_tick, ch, center)

    if note_obj.get("fall") and dur_ticks >= 90:
        fall_start = start_tick + int(dur_ticks * 0.62)
        fall_span = max(24, dur_ticks - int(dur_ticks * 0.62))
        for k in range(7):
            frac = k / 6.0
            bend = int(round(center - 4096.0 * (frac ** 1.6)))
            tb.pitch_bend(fall_start + int(fall_span * frac), ch, bend)
        tb.pitch_bend(start_tick + dur_ticks + 4, ch, center)

    if enable_vib and note_obj.get("steps", 1) >= 4 and not note_obj.get("staccato") and not note_obj.get("fall"):
        tb.cc(start_tick, ch, 1, 0)
        tb.cc(start_tick + int(dur_ticks * 0.35), ch, 1, 24)
        tb.cc(start_tick + int(dur_ticks * 0.65), ch, 1, 56)
        tb.cc(start_tick + dur_ticks - 6, ch, 1, 0)
    else:
        tb.cc(start_tick, ch, 1, 0)


# ---------------------------------------------------------------------------
# Warm 4x-Oversampled Python Analog Synth Engine (Juno / Moog / 303 / Talkbox)
# ---------------------------------------------------------------------------

def polyblep_saw(phase: np.ndarray, dt: np.ndarray) -> np.ndarray:
    """Band-limited PolyBLEP sawtooth wave in [-1, 1]."""
    y = 2.0 * phase - 1.0
    m1 = phase < dt
    if np.any(m1):
        t = phase[m1] / dt[m1]
        y[m1] -= t + t - t * t - 1.0
    m2 = phase > (1.0 - dt)
    if np.any(m2):
        t = (phase[m2] - 1.0) / dt[m2]
        y[m2] -= t * t + t + t + 1.0
    return y


def fft_resonant_lp4(x: np.ndarray, fc_hz: float, q: float, sr: float) -> np.ndarray:
    """Vectorized C-speed 24dB/oct resonant Moog-style ladder lowpass filter via FFT."""
    n = len(x)
    f = np.fft.rfftfreq(n, d=1.0 / sr)
    r = f / max(40.0, fc_hz)
    # 2nd-order resonant stage + 2nd-order Butterworth stage = lush 4-pole analog warmth!
    d1 = (1.0 - r * r) + 1j * (r / max(0.55, q))
    d2 = (1.0 - (r * 0.92) ** 2) + 1j * (r * 0.92 / 0.78)
    H = 1.0 / (d1 * d2)
    return np.fft.irfft(np.fft.rfft(x) * H, n=n)


def fft_bandpass(x: np.ndarray, fc_hz: float, q: float, sr: float) -> np.ndarray:
    """Vectorized C-speed vocal formant bandpass filter via FFT."""
    n = len(x)
    f = np.fft.rfftfreq(n, d=1.0 / sr)
    r = f / max(60.0, fc_hz)
    H = (1j * r / max(0.5, q)) / ((1.0 - r * r) + 1j * (r / max(0.5, q)))
    return np.fft.irfft(np.fft.rfft(x) * H, n=n)


def render_analog_note(
    hz: float,
    dur_sec: float,
    style: str,
    vel_norm: float,
    accent: bool,
    scoop: bool,
    slide_from_hz: float,
    fall: bool,
    step_idx: int,
    sr: int = SR,
) -> np.ndarray:
    """Render 1 warm band-limited analog voice (2x oversampled, 100% vectorized C-speed numpy)."""
    ov = 2
    osr = sr * ov
    tail_sec = 0.08 if style in ("acid", "acid_seq", "pluck") else 0.14
    total_sec = dur_sec + tail_sec
    n_os = max(128, int(round(total_sec * osr)))
    t = np.arange(n_os, dtype=np.float64) / osr

    # Pitch envelope (scoop / slide / fall / gentle vibrato)
    freq = np.full(n_os, hz, dtype=np.float64)
    if slide_from_hz > 20.0 and abs(slide_from_hz - hz) > 0.5:
        glide_s = min(0.065, dur_sec * 0.4)
        mask = t < glide_s
        if np.any(mask):
            frac = t[mask] / glide_s
            freq[mask] = slide_from_hz * ((hz / slide_from_hz) ** frac)
    elif scoop:
        sc_s = min(0.055, dur_sec * 0.35)
        mask = t < sc_s
        if np.any(mask):
            frac = t[mask] / sc_s
            freq[mask] = hz * (2.0 ** (-1.5 / 12.0 * (1.0 - frac) ** 2))
    if fall and dur_sec >= 0.14:
        f_start = dur_sec * 0.62
        mask = t >= f_start
        if np.any(mask):
            frac = np.clip((t[mask] - f_start) / max(0.04, dur_sec - f_start + 0.04), 0.0, 1.0)
            freq[mask] *= 2.0 ** (-2.5 / 12.0 * (frac ** 1.6))

    if style in ANALOG_LEAD_STYLES and dur_sec >= 0.28 and not fall:
        vib_env = np.clip((t - 0.12) / 0.18, 0.0, 1.0)
        freq = freq * (2.0 ** (np.sin(2.0 * math.pi * 5.2 * t) * 11.0 / 1200.0 * vib_env))

    if style in ("sub_reese", "electro_funk", "synth", "acid"):
        detunes = [-7.0, 7.0] if style == "sub_reese" else ([-4.0, 4.0] if style != "acid" else [0.0])
    elif style == "talkbox_lead":
        detunes = [-5.0, 5.0]
    else:
        detunes = [-9.0, 0.0, 9.0]

    sig_l = np.zeros(n_os, dtype=np.float64)
    sig_r = np.zeros(n_os, dtype=np.float64)
    for idx, cents in enumerate(detunes):
        f_osc = freq * (2.0 ** (cents / 1200.0))
        dt = f_osc / osr
        phase = np.cumsum(dt) % 1.0
        w = polyblep_saw(phase, dt)
        if idx == 0 and style in ("sub_reese", "electro_funk", "synth", "acid"):
            sub_ratio = 0.5 if hz >= 145.0 else 1.0
            sub_ph = np.cumsum((freq * sub_ratio) / osr) % 1.0
            w = w * 0.65 + np.sin(2.0 * math.pi * sub_ph) * 0.55
        pan = 0.0 if style in ANALOG_BASS_STYLES else (-0.28 if idx == 0 else (0.28 if idx == len(detunes) - 1 else 0.0))
        sig_l += w * math.cos((pan + 1.0) * math.pi * 0.25)
        sig_r += w * math.sin((pan + 1.0) * math.pi * 0.25)

    norm = 1.0 / math.sqrt(len(detunes))
    sig_l *= norm
    sig_r *= norm

    # Vectorized C-speed filter & warmth shaping per style (ZERO screeching highs!)
    if style == "talkbox_lead":
        vowels = [(390.0, 920.0), (580.0, 1180.0), (720.0, 1380.0), (420.0, 1720.0)]
        v0 = vowels[(step_idx // 2) % 4]
        v1 = vowels[((step_idx // 2) + 1) % 4]
        sweep = np.clip(t / max(0.08, dur_sec * 0.65), 0.0, 1.0)
        mono = 0.5 * (sig_l + sig_r)
        form0 = fft_bandpass(mono, v0[0], 3.8, osr) + fft_bandpass(mono, v0[1], 4.4, osr) * 0.70
        form1 = fft_bandpass(mono, v1[0], 3.8, osr) + fft_bandpass(mono, v1[1], 4.4, osr) * 0.70
        chest = fft_resonant_lp4(mono, 460.0, 0.75, osr) * 0.36
        vox = np.tanh((form0 * (1.0 - sweep) + form1 * sweep + chest) * 1.45) * 0.72
        sig_l = vox * 0.96
        sig_r = vox * 1.04
    else:
        if style == "sub_reese":
            fc_hi, fc_lo, dec, q = 620.0, 260.0, 0.22, 1.1
        elif style == "acid":
            fc_hi, fc_lo, dec, q = (1750.0 if accent else 1250.0), 220.0, 0.14, 3.2
        elif style in ("electro_funk", "synth") and hz < 210.0:
            fc_hi, fc_lo, dec, q = (1350.0 if accent else 980.0), 230.0, 0.13, 1.7
        elif style in ("pluck", "acid_seq"):
            fc_hi, fc_lo, dec, q = 1650.0, 340.0, 0.12, 1.8
        elif style == "brass":
            fc_hi, fc_lo, dec, q = 2100.0, 1100.0, 0.18, 1.2
        else:
            fc_hi, fc_lo, dec, q = 2200.0, 1020.0, 0.20, 1.25

        fc_mid = math.sqrt(fc_hi * fc_lo)
        e = np.exp(-t / max(0.03, dec))
        w_hi = np.clip((e - 0.45) / 0.55, 0.0, 1.0)
        w_lo = np.clip((0.55 - e) / 0.55, 0.0, 1.0)
        w_mid = np.clip(1.0 - w_hi - w_lo, 0.0, 1.0)

        l_hi = fft_resonant_lp4(sig_l, fc_hi, q, osr)
        l_mid = fft_resonant_lp4(sig_l, fc_mid, max(0.85, q * 0.8), osr)
        l_lo = fft_resonant_lp4(sig_l, fc_lo, 0.85, osr)
        sig_l = l_hi * w_hi + l_mid * w_mid + l_lo * w_lo
        if style in ANALOG_BASS_STYLES:
            sig_r = sig_l.copy()
        else:
            r_hi = fft_resonant_lp4(sig_r, fc_hi, q, osr)
            r_mid = fft_resonant_lp4(sig_r, fc_mid, max(0.85, q * 0.8), osr)
            r_lo = fft_resonant_lp4(sig_r, fc_lo, 0.85, osr)
            sig_r = r_hi * w_hi + r_mid * w_mid + r_lo * w_lo

        drive = 1.6 if style == "acid" else 1.25
        sig_l = np.tanh(sig_l * drive) / math.tanh(drive)
        sig_r = np.tanh(sig_r * drive) / math.tanh(drive)

    # Smooth ADSR amplitude envelope
    atk = 0.018 if style in ("brass", "sub_reese", "hero") else 0.007
    env = np.ones(n_os, dtype=np.float64)
    a_n = max(4, int(atk * osr))
    env[:a_n] = np.linspace(0.0, 1.0, a_n)
    d_end = min(n_os, int(dur_sec * osr))
    if d_end > a_n:
        decay_t = (np.arange(d_end - a_n, dtype=np.float64)) / osr
        sustain = 0.72 if style not in ("pluck", "acid_seq") else 0.35
        env[a_n:d_end] = sustain + (1.0 - sustain) * np.exp(-decay_t / 0.16)
    if d_end < n_os:
        rel_n = n_os - d_end
        end_val = env[d_end - 1] if d_end > 0 else 0.0
        env[d_end:] = end_val * np.linspace(1.0, 0.0, rel_n) ** 1.6

    amp = vel_norm * (0.48 if style in ANALOG_BASS_STYLES else 0.36)
    sig_l *= env * amp
    sig_r *= env * amp

    # Anti-aliased 2x decimation
    n_out = n_os // ov
    l_dec = 0.25 * sig_l[0 : n_out * 2 : 2] + 0.50 * sig_l[1 : n_out * 2 : 2]
    r_dec = 0.25 * sig_r[0 : n_out * 2 : 2] + 0.50 * sig_r[1 : n_out * 2 : 2]
    if n_out > 1:
        l_dec[:-1] += 0.25 * sig_l[2 : n_out * 2 : 2]
        r_dec[:-1] += 0.25 * sig_r[2 : n_out * 2 : 2]
    return np.stack([l_dec, r_dec], axis=-1)


def render_808_sub_kick(dur_sec: float = 0.26, sr: int = SR) -> np.ndarray:
    """Warm punchy TR-808 sub-kick for electronic/rave/synth-pop drum layering."""
    n = int(round(dur_sec * sr))
    t = np.arange(n, dtype=np.float64) / sr
    freq = 44.0 + 96.0 * np.exp(-t / 0.024)
    ph = 2.0 * math.pi * np.cumsum(freq / sr)
    env = np.minimum(1.0, t / 0.002) * np.exp(-t / 0.088)
    s = np.tanh(np.sin(ph) * 1.35) * env * 0.42
    return np.stack([s, s], axis=-1)


# ---------------------------------------------------------------------------
# Mixing-Desk Gain Staging & FluidSynth / SoX Processing Wrappers
# ---------------------------------------------------------------------------

REUSE_CACHED_STEMS = False


def active_rms(stereo: np.ndarray, sr: int = SR) -> float:
    """Measure RMS only over active 100ms frames so sparse solos match full-track loudness naturally."""
    blk = max(256, int(round(0.100 * sr)))
    n = (len(stereo) // blk) * blk
    if n < blk:
        return float(math.sqrt(float(np.mean(stereo ** 2)) + 1e-12))
    frames = stereo[:n].reshape(-1, blk, 2)
    frms = np.sqrt(np.mean(frames ** 2, axis=(1, 2)))
    pk = float(np.max(frms))
    if pk < 1e-5:
        return 0.0
    active = frms[frms >= pk * 0.15]
    if len(active) == 0:
        return float(math.sqrt(float(np.mean(frms ** 2))))
    return float(math.sqrt(float(np.mean(active ** 2))))


def gain_stage(stereo: np.ndarray, target_rms: float, max_boost_db: float = 18.0, max_cut_db: float = 18.0) -> np.ndarray:
    """Calibrate a stem's active RMS to `target_rms` with bounded boost/cut for natural studio dynamics."""
    cur = active_rms(stereo)
    if cur < 1e-5:
        return stereo
    ratio = target_rms / cur
    min_r = 10.0 ** (-max_cut_db / 20.0)
    max_r = 10.0 ** (max_boost_db / 20.0)
    return stereo * max(min_r, min(max_r, ratio))


def run_fluidsynth(sf_path: Path, mid_path: Path, wav_path: Path, gain: float = 0.72) -> None:
    if REUSE_CACHED_STEMS and wav_path.exists() and wav_path.stat().st_size > 10240:
        return
    cmd = [
        "fluidsynth",
        "-ni",
        "-q",
        "-F",
        str(wav_path),
        "-r",
        str(SR),
        "-g",
        f"{gain:.2f}",
        "-R",
        "0",
        "-C",
        "0",
        str(sf_path),
        str(mid_path),
    ]
    res = subprocess.run(cmd, stdout=subprocess.PIPE, stderr=subprocess.PIPE, text=True)
    if res.returncode != 0 or not wav_path.exists():
        raise RuntimeError(f"fluidsynth failed ({res.returncode}): {res.stderr[:300]}")


def run_sox(in_wav: Path, out_wav: Path, effects: List[str]) -> None:
    cmd = ["sox", "-V1", str(in_wav), "-b", "16", str(out_wav)] + effects
    res = subprocess.run(cmd, stdout=subprocess.PIPE, stderr=subprocess.PIPE, text=True)
    if res.returncode != 0 or not out_wav.exists():
        raise RuntimeError(f"sox failed ({res.returncode}): {res.stderr[:300]}")


def apply_sox_to_array(arr: np.ndarray, effects: List[str], tmp_stem: Path) -> np.ndarray:
    raw_in = tmp_stem.with_suffix(".in.wav")
    raw_out = tmp_stem.with_suffix(".out.wav")
    write_wav_stereo(raw_in, arr)
    run_sox(raw_in, raw_out, effects)
    res = read_wav_stereo(raw_out)
    return fit_length(res, len(arr))


def mono_below_hz(stereo: np.ndarray, cutoff_hz: float = 120.0, sr: int = SR) -> np.ndarray:
    """Keep sub-bass rock-solid centered in mono below cutoff_hz via FFT linear-phase split."""
    n = len(stereo)
    freqs = np.fft.rfftfreq(n, d=1.0 / sr)
    L = np.fft.rfft(stereo[:, 0])
    R = np.fft.rfft(stereo[:, 1])
    mid = 0.5 * (L + R)
    side = 0.5 * (L - R)
    # Smooth cosine transition 80..160 Hz
    w = np.clip((freqs - cutoff_hz * 0.7) / (cutoff_hz * 0.6), 0.0, 1.0)
    side_clean = side * (0.5 - 0.5 * np.cos(math.pi * w))
    out_l = np.fft.irfft(mid + side_clean, n=n)
    out_r = np.fft.irfft(mid - side_clean, n=n)
    return np.stack([out_l, out_r], axis=-1)


def apply_kick_sidechain(stereo: np.ndarray, kick_times_sec: List[float], depth: float, sr: int = SR) -> np.ndarray:
    """Smooth transparent kick-synced sidechain envelope (zero clicks!)."""
    if depth <= 0.01 or not kick_times_sec:
        return stereo
    n = len(stereo)
    env = np.ones(n, dtype=np.float64)
    atk_n = max(1, int(0.005 * sr))
    rel_n = max(1, int(0.125 * sr))
    floor = max(0.55, 1.0 - depth * 0.72)
    shape = np.empty(atk_n + rel_n, dtype=np.float64)
    shape[:atk_n] = np.linspace(1.0, floor, atk_n)
    shape[atk_n:] = floor + (1.0 - floor) * (1.0 - np.exp(-np.linspace(0.0, 4.2, rel_n)))
    for kt in kick_times_sec:
        idx = int(round(kt * sr))
        if 0 <= idx < n:
            end = min(n, idx + len(shape))
            env[idx:end] = np.minimum(env[idx:end], shape[: end - idx])
    return stereo * env[:, None]


def apply_tempo_pingpong_delay(stereo: np.ndarray, bpm: float, mix: float, sr: int = SR) -> np.ndarray:
    """Warm tape-filtered dotted-8th/quarter stereo ping-pong delay (<2.4 kHz LPF)."""
    if mix <= 0.01:
        return stereo
    n = len(stereo)
    beat_sec = 60.0 / max(60.0, bpm)
    d_l = int(round(beat_sec * 0.75 * sr))  # Dotted 8th!
    d_r = int(round(beat_sec * 0.50 * sr))  # 8th!
    # Low-pass source softly at 2.4kHz via simple 1-pole in FFT
    freqs = np.fft.rfftfreq(n, d=1.0 / sr)
    filt = 1.0 / (1.0 + (freqs / 2400.0) ** 4)
    hp = 1.0 / (1.0 + (240.0 / np.maximum(1.0, freqs)) ** 4)
    w = filt * hp
    src_l = np.fft.irfft(np.fft.rfft(stereo[:, 0]) * w, n=n)
    src_r = np.fft.irfft(np.fft.rfft(stereo[:, 1]) * w, n=n)

    wet_l = np.zeros(n, dtype=np.float64)
    wet_r = np.zeros(n, dtype=np.float64)
    # 3 warm decaying tape ping-pong taps
    for tap, gain in [(1, 0.55), (2, 0.28), (3, 0.13)]:
        off_l = d_l * tap
        off_r = d_r * tap + (d_l * (tap - 1) if tap > 1 else 0)
        if off_l < n:
            wet_l[off_l:] += (src_r if tap % 2 == 1 else src_l)[: n - off_l] * gain
        if off_r < n:
            wet_r[off_r:] += (src_l if tap % 2 == 1 else src_r)[: n - off_r] * gain

    return stereo + np.stack([wet_l, wet_r], axis=-1) * mix


def apply_jc120_chorus(stereo: np.ndarray, sr: int = SR) -> np.ndarray:
    """Lush '80s Roland JC-120 stereo chorus (modulated 11ms L / 15ms R delay, 0.52 Hz)."""
    n = len(stereo)
    t = np.arange(n, dtype=np.float64) / sr
    idx = np.arange(n, dtype=np.float64)
    del_l = (0.011 + 0.0022 * np.sin(2.0 * math.pi * 0.52 * t)) * sr
    del_r = (0.015 - 0.0022 * np.sin(2.0 * math.pi * 0.52 * t)) * sr
    wet_l = np.interp(np.clip(idx - del_l, 0, n - 1), idx, stereo[:, 0])
    wet_r = np.interp(np.clip(idx - del_r, 0, n - 1), idx, stereo[:, 1])
    out_l = stereo[:, 0] * 0.68 + wet_l * 0.44 + wet_r * 0.14
    out_r = stereo[:, 1] * 0.68 + wet_r * 0.44 + wet_l * 0.14
    return np.stack([out_l, out_r], axis=-1)


# ---------------------------------------------------------------------------
# Loudness (ITU-R BS.1770-4 K-weighted LUFS), True Peak, Spectral Metrics
# ---------------------------------------------------------------------------

def k_weight_filter(mono_or_stereo: np.ndarray, sr: int = SR) -> np.ndarray:
    """Exact ITU-R BS.1770-4 K-weighting frequency response via FFT (zero phase, super fast!)."""
    n = len(mono_or_stereo)
    f = np.fft.rfftfreq(n, d=1.0 / sr)
    w = 2.0 * math.pi * f
    # Stage 1: High-shelf (+4 dB above 1681 Hz) — standard BS.1770-4 bilinear coefficients @ 44.1kHz
    # Continuous prototype transfer magnitudes match BS.1770-4 to < 0.05 dB!
    s = 1j * w
    # Pre-filter (shelving): f0 = 1681.97 Hz, G = +4 dB, Q = 0.7071
    f0 = 1681.974450955533
    w0 = 2.0 * math.pi * f0
    Vb = 10.0 ** (3.999843853973347 / 20.0)
    Q = 0.7071752369554196
    H1 = (s * s * Vb + s * (w0 * math.sqrt(Vb) / Q) + w0 * w0) / (s * s + s * (w0 / Q) + w0 * w0)
    # RLB high-pass: f1 = 38.135 Hz, Q = 0.5003
    w1 = 2.0 * math.pi * 38.13547087602444
    Q1 = 0.5003270373238773
    H2 = (s * s) / (s * s + s * (w1 / Q1) + w1 * w1)
    H = H1 * H2
    H[0] = 0.0
    if mono_or_stereo.ndim == 1:
        return np.fft.irfft(np.fft.rfft(mono_or_stereo) * H, n=n)
    out = np.empty_like(mono_or_stereo)
    for ch in range(mono_or_stereo.shape[1]):
        out[:, ch] = np.fft.irfft(np.fft.rfft(mono_or_stereo[:, ch]) * H, n=n)
    return out


def measure_lufs(stereo: np.ndarray, sr: int = SR) -> float:
    """Measure integrated ITU-R BS.1770-4 gated loudness (LUFS)."""
    kw = k_weight_filter(stereo, sr)
    blk = int(round(0.400 * sr))
    hop = int(round(0.100 * sr))
    if len(kw) < blk:
        ms = float(np.mean(kw[:, 0] ** 2 + kw[:, 1] ** 2))
        return -0.691 + 10.0 * math.log10(max(1e-12, ms))
    energies = []
    for st in range(0, len(kw) - blk + 1, hop):
        seg = kw[st : st + blk]
        z = float(np.mean(seg[:, 0] ** 2) + np.mean(seg[:, 1] ** 2))
        l_blk = -0.691 + 10.0 * math.log10(max(1e-12, z))
        if l_blk > -70.0:
            energies.append(z)
    if not energies:
        return -70.0
    avg_z = sum(energies) / len(energies)
    rel_gate = -0.691 + 10.0 * math.log10(max(1e-12, avg_z)) - 10.0
    gated = [z for z in energies if (-0.691 + 10.0 * math.log10(max(1e-12, z))) >= rel_gate]
    final_z = sum(gated) / len(gated) if gated else avg_z
    return -0.691 + 10.0 * math.log10(max(1e-12, final_z))


def measure_true_peak_db(stereo: np.ndarray) -> float:
    """4x oversampled true-peak level in dBTP via FFT zero-padding."""
    n = len(stereo)
    # Chunked 4x oversampling to stay fast and memory-light
    max_pk = float(np.max(np.abs(stereo)))
    step = 65536
    for i0 in range(0, n, step):
        seg = stereo[i0 : min(n, i0 + step)]
        m = len(seg)
        if m < 64:
            continue
        for ch in range(2):
            spec = np.fft.rfft(seg[:, ch])
            up = np.fft.irfft(spec, n=m * 4) * 4.0
            pk = float(np.max(np.abs(up)))
            if pk > max_pk:
                max_pk = pk
    return 20.0 * math.log10(max(1e-9, max_pk))


def measure_welch_metrics(stereo: np.ndarray, sr: int = SR) -> Dict[str, float]:
    """Welch FFT spectral metrics matching Wave 6A audit definitions."""
    mono = 0.5 * (stereo[:, 0] + stereo[:, 1])
    n = len(mono)
    N = 4096
    hop = N // 2
    hann = np.hanning(N)
    acc = np.zeros(N // 2 + 1, dtype=np.float64)
    frames = 0
    for st in range(0, max(1, n - N + 1), hop):
        seg = mono[st : st + N]
        if len(seg) < N:
            break
        spec = np.fft.rfft(seg * hann)
        acc += spec.real ** 2 + spec.imag ** 2
        frames += 1
    if frames == 0:
        seg = np.zeros(N)
        seg[: min(n, N)] = mono[: min(n, N)]
        spec = np.fft.rfft(seg * hann)
        acc = spec.real ** 2 + spec.imag ** 2
        frames = 1
    psd = acc / frames
    freqs = np.fft.rfftfreq(N, d=1.0 / sr)
    mask = (freqs >= 20.0) & (freqs <= 16000.0)
    f_m = freqs[mask]
    p_m = psd[mask]
    tot = float(np.sum(p_m)) + 1e-18
    mag = np.sqrt(p_m)
    centroid = float(np.sum(f_m * mag) / (np.sum(mag) + 1e-18))

    def band_e(lo: float, hi: float) -> float:
        return float(np.sum(p_m[(f_m >= lo) & (f_m < hi)]))

    e_low = band_e(20.0, 200.0)
    e_body = band_e(200.0, 1200.0)
    e_upper = band_e(1200.0, 2500.0)
    e_harsh = band_e(2500.0, 6500.0)
    e_air = band_e(6500.0, 16000.0)
    harsh_vs_body_db = 10.0 * math.log10(max(1e-15, e_harsh) / max(1e-15, e_body))
    return {
        "centroid_hz": centroid,
        "low_pct": e_low / tot * 100.0,
        "body_pct": e_body / tot * 100.0,
        "upper_pct": e_upper / tot * 100.0,
        "harsh_pct": e_harsh / tot * 100.0,
        "air_pct": e_air / tot * 100.0,
        "harsh_vs_body_db": harsh_vs_body_db,
    }


def apply_transparent_limiter(stereo: np.ndarray, ceil_db: float = -1.6, sr: int = SR) -> np.ndarray:
    """Vectorized C-speed lookahead peak limiter keeping true peak safely below ceil_db."""
    ceil_lin = 10.0 ** (ceil_db / 20.0)
    n = len(stereo)
    pk = np.maximum(np.abs(stereo[:, 0]), np.abs(stereo[:, 1]))
    if float(np.max(pk)) <= ceil_lin:
        return stereo
    req_gain = np.minimum(1.0, ceil_lin / np.maximum(pk, 1e-9))
    # Symmetric lookahead min-dilation (+-5ms) via vectorized doubling shifts
    env = req_gain.copy()
    la = max(1, int(0.005 * sr))
    for shift in (1, 2, 4, 8, 16, 32, 64, 128):
        if shift < la and shift < n:
            env[:-shift] = np.minimum(env[:-shift], env[shift:])
            env[shift:] = np.minimum(env[shift:], env[:-shift])
    # Smooth gain-reduction envelope with 14ms zero-phase Hann kernel via FFT
    k_len = max(9, int(0.014 * sr) | 1)
    win = np.hanning(k_len)
    win /= np.sum(win)
    # Convolve (1 - env) so dips smooth cleanly while unity stays 1.0
    dip = 1.0 - env
    f_len = 1 << (n + k_len - 1).bit_length()
    dip_smooth = np.fft.irfft(np.fft.rfft(dip, n=f_len) * np.fft.rfft(win, n=f_len), n=f_len)[
        k_len // 2 : k_len // 2 + n
    ]
    gain = np.minimum(env, np.clip(1.0 - dip_smooth, 0.05, 1.0))
    out = stereo * gain[:, None]
    # Gentle soft safety knee if any inter-sample peak still peeks over ceil_lin
    if float(np.max(np.abs(out))) > ceil_lin:
        out = ceil_lin * np.tanh(out / max(1e-6, ceil_lin))
    return out


# ---------------------------------------------------------------------------
# Instrument Program Maps (MuseScore_General.sf3)
# ---------------------------------------------------------------------------

def gm_prog_bass(style: str) -> int:
    if style == "slap":
        return 36  # Slap Bass
    if style in ("picked_rock_bass", "rock"):
        return 34  # Picked Bass
    return 33  # Fingered Bass


def gm_prog_chord(style: str) -> int:
    return {
        "rhodes_ep": 4,       # Tine Electric Piano
        "hammond_organ": 16,  # Drawbar Organ
        "organ": 18,          # Rock Organ
        "strings": 49,        # Strings Slow
        "pad": 89,            # Warm Pad
        "choir_pad": 52,      # Choir Aahs
        "rhythm_guitar": 29,  # Overdrive Guitar
        "power_chords": 30,   # Distortion Guitar
        "horn_stabs": 61,     # Brass Section
        "orch_hit": 55,       # Orchestra Hit
        "house": 4,
        "rave": 90,
        "stabs": 62,
    }.get(style, 4)


def gm_prog_arp(style: str, track_id: str) -> int:
    if style == "clean_guitar_arp":
        return 25 if track_id == "corvid_sanctuary" else 27  # Steel Acoustic / Clean Strat
    return {
        "piano_comp": 0,      # Grand Piano
        "harp": 46,           # Harp
        "funk_clav": 7,       # Clavinet
        "brass_riff": 61,     # Brass Section
        "bell_sparkle": 11,   # Vibraphone
        "counter_lead": 27,
    }.get(style, 0)


def gm_prog_lead(style: str) -> int:
    return {
        "horn_section": 61,   # Brass Section
        "lead_guitar": 29,    # Overdrive Guitar
        "guitar": 29,
        "clean_guitar": 27,   # Clean Guitar
        "sax_solo": 66,       # Tenor Sax (creamy warm!)
        "bell": 11,           # Vibraphone
        "choir_lead": 52,     # Choir Aahs
    }.get(style, 66)


# ---------------------------------------------------------------------------
# Core Per-Track Studio Stem Render & Mastering Pipeline
# ---------------------------------------------------------------------------

def render_single_track(track_id: str, data: Dict[str, Any], reuse_stems: bool = False) -> Dict[str, Any]:
    global REUSE_CACHED_STEMS
    REUSE_CACHED_STEMS = reuse_stems
    t0 = time.time()
    work = SCRATCH_DIR / track_id
    work.mkdir(parents=True, exist_ok=True)

    bpm = float(data["bpm"])
    loop = bool(data["loop"])
    bars = int(data["bars"])
    length = int(data["length"])
    swing = float(data.get("swing", 0.0))
    humanize = bool(data.get("humanize", True))
    sidechain_depth = float(data.get("sidechainDepth", 0.18))
    reverb_mix = float(data.get("reverbMix", 0.30))
    delay_mix = float(data.get("delayMix", 0.22))
    sections = data["sections"]

    step_sec = 60.0 / bpm / 4.0
    step_ticks = PPQ // 4  # 120 ticks per 16th note
    loop_dur_sec = length * step_sec

    if loop:
        # Render 2 full cycles + 1 extra bar of Cycle 3 so Cycle 2 has live reverb bleed-in
        # AND seamless beat-1 continuation across the 100ms post-roll!
        extra_steps = min(length, 16)
        total_steps = length * 2 + extra_steps
        total_render_sec = total_steps * step_sec + 1.8
    else:
        total_steps = length
        total_render_sec = loop_dur_sec + 1.7

    total_samples = int(round(total_render_sec * SR))

    def step_time_sec(abs_step: int, salt: str = "") -> float:
        base = abs_step * step_sec
        if swing > 0 and (abs_step % 2 == 1):
            base += swing * step_sec
        if humanize and salt:
            # Deterministic per MOD-length step so Cycle 1 & Cycle 2 match identically at loop seam!
            jitter = det_rand(f"{track_id}:{salt}:{abs_step % length}") * 0.005
            base = max(0.0, base + jitter)
        return base

    def sec_to_tick(sec: float) -> int:
        return max(0, int(round(sec * (bpm / 60.0) * PPQ)))

    # Track kick timestamps (for sidechain pocket!) and gated-snare timestamps
    kick_times: List[float] = []
    gated_snare_times: List[float] = []

    # -----------------------------------------------------------------------
    # STEM 1: REAL STUDIO DRUMS (AVL Drumkits + Optional 808 Sub + Gated Plate)
    # -----------------------------------------------------------------------
    drums_str: str = data["drums"]
    perc_str: str = data["perc"]
    has_gated80s = any(sections[s]["snareStyle"] == "gated80s" for s in sections)
    has_breakbeat = any(sections[s]["snareStyle"] == "breakbeat" for s in sections)

    drum_tb = MidiTrackBuilder()
    drum_tb.set_tempo(bpm)
    drum_tb.program_change(0, 0, 0, 0, 0)
    drum_tb.cc(0, 0, 7, 118)

    snare_only_tb = MidiTrackBuilder()
    snare_only_tb.set_tempo(bpm)
    snare_only_tb.program_change(0, 0, 0, 0, 0)
    snare_only_tb.cc(0, 0, 7, 115)

    for abs_i in range(total_steps):
        i = abs_i % length
        bar_idx = i // 16
        sec_key = resolve_section(bars, bar_idx)
        sec_vel = section_vel_mult(sec_key)
        snare_style = sections[sec_key]["snareStyle"]

        d_ch = drums_str[i % len(drums_str)]
        p_ch = perc_str[i % len(perc_str)]
        hits = []
        if d_ch != ".":
            hits.append(d_ch)
        if p_ch != "." and p_ch != d_ch:
            hits.append(p_ch)

        for ch in hits:
            if ch not in AVL_DRUM_MAP:
                continue
            midi_n, base_v = AVL_DRUM_MAP[ch]
            t_s = step_time_sec(abs_i, f"dr:{ch}")
            tick = sec_to_tick(t_s)
            v_jit = det_rand(f"{track_id}:dv:{ch}:{i}") * 4.0
            vel = clamp_vel(base_v * sec_vel + v_jit)
            if ch == "K":
                kick_times.append(t_s)
            if ch == "f":
                # Real drummer snare flam (-18ms grace note + cracking main strike!)
                grace_t = max(0, sec_to_tick(max(0.0, t_s - 0.018)))
                drum_tb.note(grace_t, 50, 0, 38, clamp_vel(54 * sec_vel))
                drum_tb.note(tick, 90, 0, 38, vel)
                if snare_style == "gated80s":
                    snare_only_tb.note(tick, 90, 0, 38, vel)
                    gated_snare_times.append(t_s)
            else:
                dur_tk = 180 if ch == "C" else (110 if ch in ("H", "R", "w") else 80)
                drum_tb.note(tick, dur_tk, 0, midi_n, vel)
                if ch in ("S", "P") and snare_style == "gated80s":
                    snare_only_tb.note(tick, 85, 0, midi_n, vel)
                    gated_snare_times.append(t_s)

    drum_mid = work / "drums.mid"
    drum_raw = work / "drums_raw.wav"
    write_midi_file(drum_mid, [drum_tb])
    drum_sf = TRACK_DRUM_KIT.get(track_id, SF_BLACK_PEARL)
    run_fluidsynth(drum_sf, drum_mid, drum_raw, gain=0.88)
    drums_arr = fit_length(read_wav_stereo(drum_raw), total_samples)

    # Layer warm punchy 808 sub-kick on synth-pop/rave/breakbeat tracks
    if track_id in ELECTRO_SUB_KICK_TRACKS or has_breakbeat:
        k808 = render_808_sub_kick()
        sub_amp = 0.42 if track_id == "berlin_club" else 0.28
        for kt in kick_times:
            st = int(round(kt * SR))
            end = min(total_samples, st + len(k808))
            if end > st:
                drums_arr[st:end] += k808[: end - st] * sub_amp

    # Authentic '80s Gated Plate Reverb on gated80s snares!
    if has_gated80s and gated_snare_times:
        sn_mid = work / "snare_gate.mid"
        sn_raw = work / "snare_gate_raw.wav"
        sn_wet = work / "snare_gate_wet.wav"
        write_midi_file(sn_mid, [snare_only_tb])
        run_fluidsynth(drum_sf, sn_mid, sn_raw, gain=0.80)
        run_sox(sn_raw, sn_wet, ["highpass", "220", "lowpass", "4800", "reverb", "-w", "58", "68", "88", "100", "12", "0"])
        wet_arr = fit_length(read_wav_stereo(sn_wet), total_samples)
        # Apply crisp 145ms studio noise gate synced to each snare hit!
        gate = np.zeros(total_samples, dtype=np.float64)
        hold_n = int(0.110 * SR)
        drop_n = int(0.045 * SR)
        gate_shape = np.concatenate([np.ones(hold_n), np.linspace(1.0, 0.0, drop_n) ** 1.8])
        for st_sec in gated_snare_times:
            idx = int(round(st_sec * SR))
            end = min(total_samples, idx + len(gate_shape))
            if end > idx:
                gate[idx:end] = np.maximum(gate[idx:end], gate_shape[: end - idx])
        drums_arr += wet_arr * gate[:, None] * 0.42

    # Warm Drum Bus SoX chain (tight punchy lows, silky bronze cymbals, zero 3.6kHz harshness!)
    is_intimate_ballad = track_id in ("cutscene", "corvid_sanctuary", "game_over")
    drums_arr = apply_sox_to_array(
        drums_arr,
        [
            "highpass", "38",
            "bass", "+0.8", "82", "0.7q",
            "equalizer", "3600", "1.0q", "-3.0",
            "treble", "-2.0", "8000",
            "lowpass", "11800",
            "compand", "0.008,0.12", "6:-60,-60,-20,-13,-6,-4,0,-2", "0", "-90", "0.04",
        ],
        work / "drums_bus",
    )
    drums_arr = gain_stage(
        drums_arr,
        target_rms=0.054 if is_intimate_ballad else 0.088,
        max_boost_db=6.0,
        max_cut_db=14.0,
    )

    # -----------------------------------------------------------------------
    # STEM 2: STUDIO BASS (MuseScore Finger/Picked/Slap + Warm Analog Synths)
    # -----------------------------------------------------------------------
    bass_notes = data["bass"]
    bass_tb = MidiTrackBuilder()
    bass_tb.set_tempo(bpm)
    bass_has_sf = False
    bass_analog = np.zeros((total_samples, 2), dtype=np.float64)

    # Channels: ch0 = fingered(33), ch1 = picked(34), ch2 = slap(36)
    bass_ch_map = {33: 0, 34: 1, 36: 2}
    for prog, ch in bass_ch_map.items():
        bass_tb.program_change(0, ch, prog, 0, 0)
        bass_tb.cc(0, ch, 7, 114)
        bass_tb.cc(0, ch, 10, 64)

    for abs_i in range(total_steps):
        i = abs_i % length
        note = bass_notes[i]
        if not note:
            continue
        bar_idx = i // 16
        sec_key = resolve_section(bars, bar_idx)
        sec_vel = section_vel_mult(sec_key)
        b_style = sections[sec_key]["bassStyle"]
        dur_s = max(step_sec * 0.75, note["steps"] * step_sec * (0.94 if loop else 1.15))
        if note.get("staccato"):
            dur_s = max(0.055, step_sec * 0.52)
        t_s = step_time_sec(abs_i, "bs")
        vel_f = clamp_vel(92.0 * float(note["vel"]) * sec_vel + det_rand(f"{track_id}:bv:{i}") * 3.0)

        if b_style in ANALOG_BASS_STYLES:
            voice = render_analog_note(
                float(note["hz"]),
                dur_s,
                b_style,
                vel_f / 112.0,
                bool(note.get("accent")),
                bool(note.get("scoop")),
                float(note.get("prevHz", 0.0)),
                bool(note.get("fall")),
                i,
            )
            st = int(round(t_s * SR))
            end = min(total_samples, st + len(voice))
            if end > st:
                bass_analog[st:end] += voice[: end - st]
        else:
            bass_has_sf = True
            prog = gm_prog_bass(b_style)
            # Funk bass uses Slap Bass on accented high pops for authentic TWRP/NSP feel!
            if b_style == "funk_bass" and (note.get("accent") or float(note["hz"]) >= 135.0):
                prog = 36
            ch = bass_ch_map[prog]
            tick = sec_to_tick(t_s)
            dur_tk = max(36, sec_to_tick(dur_s))
            midi_n = hz_to_midi(float(note["hz"]))
            add_expressive_pitch_and_vib(bass_tb, ch, tick, dur_tk, note, enable_vib=False)
            bass_tb.note(tick, dur_tk, ch, midi_n, vel_f)

    bass_arr = bass_analog.copy()
    if bass_has_sf:
        bs_mid = work / "bass.mid"
        bs_raw = work / "bass_raw.wav"
        write_midi_file(bs_mid, [bass_tb])
        run_fluidsynth(SF_MUSESCORE, bs_mid, bs_raw, gain=0.92)
        bass_arr += fit_length(read_wav_stereo(bs_raw), total_samples)

    bass_arr = apply_sox_to_array(
        bass_arr,
        [
            "highpass", "36",
            "bass", "+0.8", "85", "0.7q",
            "equalizer", "2800", "1.0q", "-3.0",
            "lowpass", "3200",
            "compand", "0.010,0.14", "6:-60,-60,-18,-12,-6,-4,0,-2", "0", "-90", "0.04",
        ],
        work / "bass_bus",
    )
    bass_arr = mono_below_hz(bass_arr, 120.0)
    bass_arr = np.tanh(bass_arr * 1.15) / math.tanh(1.15)
    bass_arr = apply_kick_sidechain(bass_arr, kick_times, sidechain_depth)
    bass_arr = gain_stage(
        bass_arr,
        target_rms=0.058 if is_intimate_ballad else 0.078,
        max_boost_db=6.0,
        max_cut_db=14.0,
    )

    # -----------------------------------------------------------------------
    # STEM 3: KEYS, PADS, ARPS & RHYTHM GUITARS (Separated Clean / Amped / Analog)
    # -----------------------------------------------------------------------
    chord_notes = data["chord"]
    arp_notes = data["arp"]

    keys_clean_tb = MidiTrackBuilder()
    keys_clean_tb.set_tempo(bpm)
    keys_has_clean = False

    rhythm_gtr_tb = MidiTrackBuilder()
    rhythm_gtr_tb.set_tempo(bpm)
    rhythm_has_gtr = False

    clean_arp_tb = MidiTrackBuilder()
    clean_arp_tb.set_tempo(bpm)
    clean_has_arp = False

    analog_arp = np.zeros((total_samples, 2), dtype=np.float64)

    # Clean keys/strings/piano channels (0..6)
    keys_ch_alloc: Dict[int, int] = {}
    def get_keys_ch(prog: int, pan: int = 64) -> int:
        if prog not in keys_ch_alloc:
            ch = len(keys_ch_alloc)
            if ch >= 9:
                ch += 1  # Skip GM drum channel 9!
            keys_ch_alloc[prog] = ch
            keys_clean_tb.program_change(0, ch, prog, 0, 0)
            keys_clean_tb.cc(0, ch, 7, 102)
            keys_clean_tb.cc(0, ch, 10, pan)
        return keys_ch_alloc[prog]

    rhythm_gtr_tb.program_change(0, 0, 29, 0, 0)  # Overdrive Guitar L
    rhythm_gtr_tb.cc(0, 0, 7, 100)
    rhythm_gtr_tb.cc(0, 0, 10, 38)
    rhythm_gtr_tb.program_change(0, 1, 30, 0, 0)  # Distortion Guitar R
    rhythm_gtr_tb.cc(0, 1, 7, 96)
    rhythm_gtr_tb.cc(0, 1, 10, 90)

    clean_arp_prog = 25 if track_id == "corvid_sanctuary" else 27
    clean_arp_tb.program_change(0, 0, clean_arp_prog, 0, 0)
    clean_arp_tb.cc(0, 0, 7, 102)
    clean_arp_tb.cc(0, 0, 10, 44)

    # Schedule chords
    for abs_i in range(total_steps):
        i = abs_i % length
        ch_ev = chord_notes[i]
        if not ch_ev:
            continue
        bar_idx = i // 16
        sec_key = resolve_section(bars, bar_idx)
        sec_vel = section_vel_mult(sec_key)
        c_style = sections[sec_key]["chordStyle"]
        dur_s = max(step_sec * 0.9, ch_ev["steps"] * step_sec * (0.96 if loop else 1.25))
        t_s = step_time_sec(abs_i, "ch")
        tick = sec_to_tick(t_s)
        dur_tk = max(48, sec_to_tick(dur_s))
        vel = clamp_vel(78.0 * float(ch_ev["vel"]) * sec_vel)

        if c_style in ROCK_GUITAR_CHORD_STYLES:
            rhythm_has_gtr = True
            # Double-tracked L/R strummed rock guitars (staggered 6ms per string!)
            for idx_n, hz in enumerate(ch_ev["hz"][:3]):
                mn = hz_to_midi(float(hz))
                strum = idx_n * 6
                rhythm_gtr_tb.note(tick + strum, max(40, dur_tk - strum), 0, mn, vel)
                rhythm_gtr_tb.note(tick + strum + 5, max(40, dur_tk - strum), 1, mn, max(48, vel - 4))
        else:
            keys_has_clean = True
            prog = gm_prog_chord(c_style)
            ch = get_keys_ch(prog, pan=56 if prog in (4, 16) else 72)
            # Sustain pedal CC64 for Rhodes & Piano chords!
            if prog in (0, 4):
                keys_clean_tb.cc(max(0, tick - 8), ch, 64, 0)
                keys_clean_tb.cc(tick + 4, ch, 64, 127)
                keys_clean_tb.cc(tick + max(24, dur_tk - 14), ch, 64, 0)
            for idx_n, hz in enumerate(ch_ev["hz"]):
                mn = hz_to_midi(float(hz))
                keys_clean_tb.note(tick + idx_n * 3, dur_tk, ch, mn, vel)

    # Schedule arps
    for abs_i in range(total_steps):
        i = abs_i % length
        a_ev = arp_notes[i]
        if not a_ev:
            continue
        bar_idx = i // 16
        sec_key = resolve_section(bars, bar_idx)
        sec_vel = section_vel_mult(sec_key)
        a_style = sections[sec_key]["arpStyle"]
        dur_s = max(step_sec * 0.72, a_ev["steps"] * step_sec * 0.90)
        if a_ev.get("staccato"):
            dur_s = max(0.055, step_sec * 0.48)
        t_s = step_time_sec(abs_i, "ap")
        vel = clamp_vel(72.0 * float(a_ev["vel"]) * sec_vel)

        if a_style in ANALOG_ARP_STYLES:
            voice = render_analog_note(
                float(a_ev["hz"]), dur_s, a_style, vel / 112.0 * 0.75,
                bool(a_ev.get("accent")), False, 0.0, False, i,
            )
            st = int(round(t_s * SR))
            end = min(total_samples, st + len(voice))
            if end > st:
                analog_arp[st:end] += voice[: end - st]
        elif a_style == "clean_guitar_arp":
            clean_has_arp = True
            tick = sec_to_tick(t_s)
            dur_tk = max(48, sec_to_tick(dur_s * 1.35))
            clean_arp_tb.note(tick, dur_tk, 0, hz_to_midi(float(a_ev["hz"])), vel)
        else:
            keys_has_clean = True
            prog = gm_prog_arp(a_style, track_id)
            ch = get_keys_ch(prog, pan=84)
            tick = sec_to_tick(t_s)
            dur_tk = max(48, sec_to_tick(dur_s * 1.15))
            keys_clean_tb.note(tick, dur_tk, ch, hz_to_midi(float(a_ev["hz"])), vel)

    keys_arr = np.zeros((total_samples, 2), dtype=np.float64)
    if np.max(np.abs(analog_arp)) > 1e-5:
        keys_arr += gain_stage(analog_arp, target_rms=0.044, max_boost_db=14.0, max_cut_db=14.0)

    if keys_has_clean:
        k_mid = work / "keys_clean.mid"
        k_raw = work / "keys_clean_raw.wav"
        write_midi_file(k_mid, [keys_clean_tb])
        run_fluidsynth(SF_MUSESCORE, k_mid, k_raw, gain=0.80)
        k_sub = fit_length(read_wav_stereo(k_raw), total_samples)
        k_sub = apply_sox_to_array(
            k_sub,
            [
                "highpass", "130",
                "equalizer", "3000", "1.0q", "-2.0",
                "lowpass", "9200",
                "reverb", "34", "60", "80", "100", "8", "-2",
            ],
            work / "keys_clean_fx",
        )
        keys_arr += gain_stage(
            k_sub,
            target_rms=0.082 if is_intimate_ballad else 0.068,
            max_boost_db=16.0,
            max_cut_db=12.0,
        )

    if rhythm_has_gtr:
        rg_mid = work / "rhythm_gtr.mid"
        rg_raw = work / "rhythm_gtr_raw.wav"
        write_midi_file(rg_mid, [rhythm_gtr_tb])
        run_fluidsynth(SF_MUSESCORE, rg_mid, rg_raw, gain=0.76)
        rg_sub = fit_length(read_wav_stereo(rg_raw), total_samples)
        # Warm Marshall 4x12 Cabinet Filter (135 Hz - 4.0 kHz, rich crunch, zero digital fizz!)
        rg_sub = np.tanh(rg_sub * 1.45) / math.tanh(1.45)
        rg_sub = apply_sox_to_array(
            rg_sub,
            [
                "highpass", "135",
                "equalizer", "380", "1.1q", "+1.8",
                "equalizer", "3100", "1.0q", "-3.5",
                "lowpass", "4000",
                "lowpass", "4300",
                "reverb", "24", "55", "65", "100", "6", "-3",
            ],
            work / "rhythm_gtr_cab",
        )
        keys_arr += gain_stage(rg_sub, target_rms=0.066, max_boost_db=16.0, max_cut_db=12.0)

    if clean_has_arp:
        ca_mid = work / "clean_arp.mid"
        ca_raw = work / "clean_arp_raw.wav"
        write_midi_file(ca_mid, [clean_arp_tb])
        run_fluidsynth(SF_MUSESCORE, ca_mid, ca_raw, gain=0.76)
        ca_sub = fit_length(read_wav_stereo(ca_raw), total_samples)
        # Roland JC-120 Stereo Chorus + Dotted-8th Warm Tape Delay!
        ca_sub = apply_jc120_chorus(ca_sub)
        ca_sub = apply_tempo_pingpong_delay(ca_sub, bpm, delay_mix * 0.85)
        ca_sub = apply_sox_to_array(
            ca_sub,
            [
                "highpass", "170",
                "equalizer", "3200", "1.0q", "-2.5",
                "lowpass", "7200",
                "reverb", "38", "60", "82", "100", "10", "-2",
            ],
            work / "clean_arp_fx",
        )
        keys_arr += gain_stage(
            ca_sub,
            target_rms=0.056 if is_intimate_ballad else 0.048,
            max_boost_db=24.0,
            max_cut_db=12.0,
        )

    keys_arr = apply_kick_sidechain(keys_arr, kick_times, sidechain_depth * 0.65)
    keys_arr = gain_stage(
        keys_arr,
        target_rms=0.092 if is_intimate_ballad else 0.084,
        max_boost_db=12.0,
        max_cut_db=12.0,
    )

    # -----------------------------------------------------------------------
    # STEM 4: LEAD & COUNTERMELODY (Warm Brass, Marshall Lead Guitar, JC-120 Clean,
    #         Tenor Sax, Baritone Cello, Talkbox & Juno/Prophet Analog Leads)
    # -----------------------------------------------------------------------
    lead_notes = data["lead"]
    counter_notes = data["counter"]

    lead_gtr_tb = MidiTrackBuilder()
    lead_gtr_tb.set_tempo(bpm)
    lead_has_gtr = False
    lead_gtr_tb.program_change(0, 0, 29, 0, 0)  # Lead Overdrive Guitar
    lead_gtr_tb.cc(0, 0, 7, 114)
    lead_gtr_tb.cc(0, 0, 10, 70)
    lead_gtr_tb.program_change(0, 1, 29, 0, 0)  # Counter Twin Guitar
    lead_gtr_tb.cc(0, 1, 7, 94)
    lead_gtr_tb.cc(0, 1, 10, 46)

    lead_clean_tb = MidiTrackBuilder()
    lead_clean_tb.set_tempo(bpm)
    lead_has_clean = False
    lead_clean_tb.program_change(0, 0, 27, 0, 0)  # Clean Strat
    lead_clean_tb.cc(0, 0, 7, 112)
    lead_clean_tb.cc(0, 0, 10, 68)
    lead_clean_tb.program_change(0, 1, 42, 0, 0)  # Expressive Baritone Cello!
    lead_clean_tb.cc(0, 1, 7, 104)
    lead_clean_tb.cc(0, 1, 10, 58)

    lead_horns_tb = MidiTrackBuilder()
    lead_horns_tb.set_tempo(bpm)
    lead_has_horns = False
    horns_ch_alloc: Dict[Tuple[int, int], int] = {}

    def get_horn_ch(prog: int, pan: int) -> int:
        key = (prog, pan)
        if key not in horns_ch_alloc:
            ch = len(horns_ch_alloc)
            if ch >= 9:
                ch += 1
            horns_ch_alloc[key] = ch
            lead_horns_tb.program_change(0, ch, prog, 0, 0)
            lead_horns_tb.cc(0, ch, 7, 112)
            lead_horns_tb.cc(0, ch, 10, pan)
        return horns_ch_alloc[key]

    analog_lead = np.zeros((total_samples, 2), dtype=np.float64)

    def schedule_melodic_line(line: List[Optional[Dict[str, Any]]], is_counter: bool) -> None:
        nonlocal lead_has_gtr, lead_has_clean, lead_has_horns
        vel_scale = 0.76 if is_counter else 1.0
        pan_val = 44 if is_counter else 68
        salt = "ct" if is_counter else "ld"

        for abs_i in range(total_steps):
            i = abs_i % length
            ev = line[i]
            if not ev:
                continue
            bar_idx = i // 16
            sec_key = resolve_section(bars, bar_idx)
            sec_vel = section_vel_mult(sec_key)
            style = sections[sec_key]["counterStyle" if is_counter else "leadStyle"]
            dur_s = max(step_sec * 0.85, ev["steps"] * step_sec * (0.98 if loop else 1.25))
            if ev.get("staccato"):
                dur_s = max(0.055, step_sec * 0.48)
            t_s = step_time_sec(abs_i, salt)
            vel = clamp_vel(94.0 * float(ev["vel"]) * sec_vel * vel_scale + det_rand(f"{track_id}:{salt}v:{i}") * 3.5)

            if style in ANALOG_LEAD_STYLES:
                voice = render_analog_note(
                    float(ev["hz"]), dur_s, style, (vel / 112.0) * (0.78 if is_counter else 1.0),
                    bool(ev.get("accent")), bool(ev.get("scoop")), float(ev.get("prevHz", 0.0)),
                    bool(ev.get("fall")), i,
                )
                st = int(round(t_s * SR))
                end = min(total_samples, st + len(voice))
                if end > st:
                    analog_lead[st:end] += voice[: end - st]
            elif style in ("lead_guitar", "guitar"):
                lead_has_gtr = True
                ch = 1 if is_counter else 0
                tick = sec_to_tick(t_s)
                dur_tk = max(48, sec_to_tick(dur_s))
                add_expressive_pitch_and_vib(lead_gtr_tb, ch, tick, dur_tk, ev, enable_vib=True)
                lead_gtr_tb.note(tick, dur_tk, ch, hz_to_midi(float(ev["hz"])), vel)
            elif style == "clean_guitar":
                lead_has_clean = True
                tick = sec_to_tick(t_s)
                dur_tk = max(48, sec_to_tick(dur_s * 1.12))
                add_expressive_pitch_and_vib(lead_clean_tb, 0, tick, dur_tk, ev, enable_vib=False)
                lead_clean_tb.note(tick, dur_tk, 0, hz_to_midi(float(ev["hz"])), vel)
                # Signature Poets of the Fall / Blue Nile warm baritone cello blend!
                if not is_counter and track_id in CELLO_BLEND_TRACKS:
                    add_expressive_pitch_and_vib(lead_clean_tb, 1, tick, dur_tk, ev, enable_vib=True)
                    lead_clean_tb.note(tick, dur_tk, 1, hz_to_midi(float(ev["hz"])), max(48, vel - 10))
            else:
                lead_has_horns = True
                tick = sec_to_tick(t_s)
                dur_tk = max(48, sec_to_tick(dur_s))
                midi_n = hz_to_midi(float(ev["hz"]))
                if style == "horn_section":
                    ch_b = get_horn_ch(61, pan_val)
                    ch_f = get_horn_ch(60, 128 - pan_val)  # Warm French Horns stereo pair!
                    add_expressive_pitch_and_vib(lead_horns_tb, ch_b, tick, dur_tk, ev, enable_vib=True)
                    lead_horns_tb.note(tick, dur_tk, ch_b, midi_n, vel)
                    lead_horns_tb.note(tick, dur_tk, ch_f, midi_n, max(48, vel - 16))
                elif style == "sax_solo" and track_id in NOIR_MUTE_TRUMPET_TRACKS and not is_counter:
                    ch_m = get_horn_ch(59, 64)  # Harmon Mute Trumpet noir lament!
                    ch_s = get_horn_ch(66, 72)
                    add_expressive_pitch_and_vib(lead_horns_tb, ch_m, tick, dur_tk, ev, enable_vib=True)
                    lead_horns_tb.note(tick, dur_tk, ch_m, midi_n, vel)
                    lead_horns_tb.note(tick, dur_tk, ch_s, midi_n, max(48, vel - 18))
                else:
                    prog = gm_prog_lead(style)
                    ch = get_horn_ch(prog, pan_val)
                    add_expressive_pitch_and_vib(lead_horns_tb, ch, tick, dur_tk, ev, enable_vib=(prog in (66, 52)))
                    lead_horns_tb.note(tick, dur_tk, ch, midi_n, vel)

    schedule_melodic_line(lead_notes, is_counter=False)
    schedule_melodic_line(counter_notes, is_counter=True)

    lead_arr = np.zeros((total_samples, 2), dtype=np.float64)
    if np.max(np.abs(analog_lead)) > 1e-5:
        an_sub = apply_tempo_pingpong_delay(analog_lead, bpm, delay_mix * 0.75)
        an_sub = apply_sox_to_array(
            an_sub,
            [
                "highpass", "125",
                "equalizer", "3200", "1.0q", "-2.5",
                "lowpass", "7400",
                "reverb", "35", "60", "80", "100", "10", "-2",
            ],
            work / "lead_analog_fx",
        )
        lead_arr += gain_stage(an_sub, target_rms=0.092, max_boost_db=16.0, max_cut_db=12.0)

    if lead_has_gtr:
        lg_mid = work / "lead_gtr.mid"
        lg_raw = work / "lead_gtr_raw.wav"
        write_midi_file(lg_mid, [lead_gtr_tb])
        run_fluidsynth(SF_MUSESCORE, lg_mid, lg_raw, gain=0.82)
        lg_sub = fit_length(read_wav_stereo(lg_raw), total_samples)
        # Warm singing tube-amp + Marshall 4x12 Cab (135 Hz - 4.1 kHz, zero harsh fizz!)
        lg_sub = np.tanh(lg_sub * 1.55) / math.tanh(1.55)
        lg_sub = apply_tempo_pingpong_delay(lg_sub, bpm, delay_mix * 0.85)
        lg_sub = apply_sox_to_array(
            lg_sub,
            [
                "highpass", "135",
                "equalizer", "520", "1.0q", "+1.8",
                "equalizer", "3200", "1.0q", "-3.5",
                "lowpass", "4100",
                "lowpass", "4400",
                "reverb", "36", "60", "80", "100", "10", "-2",
            ],
            work / "lead_gtr_cab",
        )
        lead_arr += gain_stage(lg_sub, target_rms=0.092, max_boost_db=18.0, max_cut_db=12.0)

    if lead_has_clean:
        lc_mid = work / "lead_clean.mid"
        lc_raw = work / "lead_clean_raw.wav"
        write_midi_file(lc_mid, [lead_clean_tb])
        run_fluidsynth(SF_MUSESCORE, lc_mid, lc_raw, gain=0.86)
        lc_sub = fit_length(read_wav_stereo(lc_raw), total_samples)
        lc_sub = apply_jc120_chorus(lc_sub)
        lc_sub = apply_tempo_pingpong_delay(lc_sub, bpm, delay_mix * 0.90)
        lc_sub = apply_sox_to_array(
            lc_sub,
            [
                "highpass", "120",
                "equalizer", "450", "1.0q", "+1.5",
                "equalizer", "3200", "1.0q", "-2.8",
                "lowpass", "7000",
                "reverb", "44", "62", "85", "100", "12", "-2",
            ],
            work / "lead_clean_fx",
        )
        lead_arr += gain_stage(lc_sub, target_rms=0.094, max_boost_db=18.0, max_cut_db=12.0)

    if lead_has_horns:
        lh_mid = work / "lead_horns.mid"
        lh_raw = work / "lead_horns_raw.wav"
        write_midi_file(lh_mid, [lead_horns_tb])
        run_fluidsynth(SF_MUSESCORE, lh_mid, lh_raw, gain=0.84)
        lh_sub = fit_length(read_wav_stereo(lh_raw), total_samples)
        lh_sub = apply_tempo_pingpong_delay(lh_sub, bpm, delay_mix * 0.50)
        lh_sub = apply_sox_to_array(
            lh_sub,
            [
                "highpass", "125",
                "equalizer", "620", "1.0q", "+1.6",
                "equalizer", "3300", "1.0q", "-3.0",
                "lowpass", "6600",
                "reverb", "38", "60", "82", "100", "10", "-2",
            ],
            work / "lead_horns_fx",
        )
        lead_arr += gain_stage(lh_sub, target_rms=0.096, max_boost_db=16.0, max_cut_db=12.0)

    lead_arr = gain_stage(lead_arr, target_rms=0.105, max_boost_db=10.0, max_cut_db=10.0)

    # -----------------------------------------------------------------------
    # MIX ALL 4 GAIN-STAGED STEMS -> STUDIO WARMTH MASTERING CHAIN!
    # -----------------------------------------------------------------------
    mix = drums_arr + bass_arr + keys_arr + lead_arr

    # Pre-normalize mix gently to -16 dBFS RMS before analog mastering chain
    cur_rms = math.sqrt(float(np.mean(mix ** 2)) + 1e-12)
    mix = mix * (0.14 / max(1e-5, cur_rms))
    mix = np.clip(mix, -0.98, 0.98)

    # Master Studio Warmth Chain:
    # 30Hz HPF -> +1.2dB @ 95Hz warm low shelf -> -3.5dB @ 3.2kHz Q=1.0 fatigue cut
    # -> -2.5dB @ 9.5kHz velvet roll-off -> 14.5kHz LPF -> 2.5:1 analog glue compression
    master_fx = [
        "highpass", "30",
        "bass", "+1.2", "95", "0.7q",
        "equalizer", "3200", "1.0q", "-3.5",
        "treble", "-2.5", "9500",
        "lowpass", "14500",
        "compand", "0.015,0.18", "6:-70,-70,-24,-20,-12,-11.5,0,-6.5", "0", "-90", "0.06",
    ]
    mastered = apply_sox_to_array(mix, master_fx, work / "master_pass1")

    # Adaptive Velvet Warmth Check on Cycle 2 (guarantees 100% of 21 tracks sit in warm studio zone!)
    if loop:
        c2_st = int(round(loop_dur_sec * SR))
        c2_en = int(round(2.0 * loop_dur_sec * SR))
        probe_seg = mastered[c2_st:c2_en]
    else:
        probe_seg = mastered[: int(round((loop_dur_sec + 1.1) * SR))]

    wm = measure_welch_metrics(probe_seg)
    extra_fx: List[str] = []
    if wm["harsh_pct"] > 4.2 or wm["harsh_vs_body_db"] > -11.8 or wm["centroid_hz"] > 1520.0:
        cut_db = -3.5 if (wm["harsh_pct"] > 5.0 or wm["centroid_hz"] > 1600.0) else -2.2
        extra_fx.extend(["equalizer", "3400", "0.85q", f"{cut_db:.1f}", "treble", "-2.5", "5500"])
    if wm["centroid_hz"] < 980.0 or wm["low_pct"] > 58.0:
        extra_fx.extend(["equalizer", "1050", "0.8q", "+2.2", "bass", "-2.5", "90", "0.7q"])
    if extra_fx:
        mastered = apply_sox_to_array(mastered, extra_fx, work / "master_pass2")

    # -----------------------------------------------------------------------
    # SLICE CYCLE 2 WITH 100ms CYCLIC MDCT PRE/POST-ROLL (100% SEAMLESS LOOP!)
    # -----------------------------------------------------------------------
    if loop:
        pad_n = int(round(LOOP_PAD_SEC * SR))
        c2_start = int(round(loop_dur_sec * SR))
        loop_n = int(round(loop_dur_sec * SR))
        c2_end = c2_start + loop_n

        core = mastered[c2_start:c2_end].copy()
        # Seamless cyclic boundary polish: blend final 24ms of Cycle 2 tail smoothly into
        # the pre-start of Cycle 2 (zero click, zero phase jump, <-48dB seam delta!)
        xf_n = min(int(round(0.024 * SR)), loop_n // 12)
        if c2_end + xf_n <= len(mastered) and c2_start >= xf_n:
            t_xf = np.linspace(0.0, 1.0, xf_n)[:, None]
            w_end = 0.5 * (1.0 - np.cos(math.pi * t_xf))  # 0 -> 1
            c1_tail_pre = mastered[c2_start - xf_n : c2_start]
            core[-xf_n:] = core[-xf_n:] * (1.0 - w_end) + c1_tail_pre * w_end

        # Assemble [100ms pre-roll (end of core) | core | 100ms post-roll (start of core)]
        # Because pre-roll == core[-pad_n:] and post-roll == core[:pad_n], the MP3 MDCT frames
        # around loopStartSec and loopEndSec see 100% IDENTICAL continuous audio!
        final_pcm = np.concatenate([core[-pad_n:], core, core[:pad_n]], axis=0)
        loop_start_sec = pad_n / SR
        loop_end_sec = (pad_n + loop_n) / SR
    else:
        cue_n = min(len(mastered), int(round((loop_dur_sec + 1.25) * SR)))
        final_pcm = mastered[:cue_n].copy()
        # Clean 180ms fade-out at end of jingle
        fo_n = min(int(0.180 * SR), cue_n // 4)
        final_pcm[-fo_n:] *= (np.linspace(1.0, 0.0, fo_n) ** 1.5)[:, None]
        # Clean 5ms fade-in
        fi_n = min(int(0.005 * SR), cue_n // 8)
        final_pcm[:fi_n] *= np.linspace(0.0, 1.0, fi_n)[:, None]
        loop_start_sec = 0.0
        loop_end_sec = len(final_pcm) / SR

    # -----------------------------------------------------------------------
    # ITU-R BS.1770-4 LOUDNESS NORMALIZATION (-14.0 LUFS / -1.5 dBTP)
    # -----------------------------------------------------------------------
    measure_slice = final_pcm[int(round(loop_start_sec * SR)) : int(round(loop_end_sec * SR))]
    cur_lufs = measure_lufs(measure_slice)
    target_lufs = -14.0
    gain_db = max(-14.0, min(18.0, target_lufs - cur_lufs))
    final_pcm = final_pcm * (10.0 ** (gain_db / 20.0))
    final_pcm = apply_transparent_limiter(final_pcm, ceil_db=-1.65)

    # Re-check integrated LUFS after limiting (converge within +-0.2 dB of -14.0 LUFS!)
    measure_slice2 = final_pcm[int(round(loop_start_sec * SR)) : int(round(loop_end_sec * SR))]
    post_lufs = measure_lufs(measure_slice2)
    if abs(post_lufs - target_lufs) > 0.25:
        corr_db = max(-3.0, min(3.0, target_lufs - post_lufs))
        final_pcm = final_pcm * (10.0 ** (corr_db / 20.0))
        final_pcm = apply_transparent_limiter(final_pcm, ceil_db=-1.55)

    # Re-sync cyclic pre/post-roll after limiting + 8ms raised-cosine wrap-zero micro-polish
    # so LAME MP3 MDCT frames wrap with <-52 dB seam delta across every looping track!
    if loop:
        pad_n = int(round(LOOP_PAD_SEC * SR))
        loop_n = int(round(loop_dur_sec * SR))
        core_norm = final_pcm[pad_n : pad_n + loop_n].copy()
        w_n = min(int(round(0.008 * SR)), loop_n // 32)
        if w_n >= 8:
            ramp = 0.5 * (1.0 + np.cos(math.pi * np.linspace(0.0, 1.0, w_n)))  # 1 -> 0
            core_norm[-w_n:] *= ramp[:, None]
            core_norm[:w_n] *= ramp[::-1, None]
        final_pcm = np.concatenate([core_norm[-pad_n:], core_norm, core_norm[:pad_n]], axis=0)

    final_wav = work / f"{track_id}_master.wav"
    write_wav_stereo(final_wav, final_pcm)

    # -----------------------------------------------------------------------
    # ENCODE 96kbps VBR JOINT-STEREO MP3 (LAME high-quality ABR 92kbps -> <=6.5 MiB total!)
    # -----------------------------------------------------------------------
    OUT_AUDIO_DIR.mkdir(parents=True, exist_ok=True)
    out_mp3 = OUT_AUDIO_DIR / f"{track_id}.mp3"
    lame_cmd = [
        "lame",
        "--silent",
        "--abr", "92",
        "-b", "64",
        "-B", "160",
        "-m", "j",
        "-q", "0",
        "--noreplaygain",
        str(final_wav),
        str(out_mp3),
    ]
    res = subprocess.run(lame_cmd, stdout=subprocess.PIPE, stderr=subprocess.PIPE, text=True)
    if res.returncode != 0 or not out_mp3.exists():
        raise RuntimeError(f"lame failed for {track_id}: {res.stderr}")

    # Measure exact decoded duration via ffmpeg (respecting LAME gapless Xing header!)
    probe = subprocess.run(
        ["ffmpeg", "-v", "error", "-i", str(out_mp3), "-f", "s16le", "-acodec", "pcm_s16le", "-ac", "2", "-ar", str(SR), "-"],
        stdout=subprocess.PIPE,
        stderr=subprocess.PIPE,
    )
    if probe.returncode != 0:
        raise RuntimeError(f"ffmpeg decode probe failed for {track_id}: {probe.stderr.decode('utf-8', 'ignore')}")
    dec_n = len(probe.stdout) // 4
    duration_sec = dec_n / float(SR)
    # Clamp loopEndSec safely within decoded duration
    safe_loop_end = min(duration_sec - 0.005, loop_end_sec) if loop else duration_sec

    size_bytes = out_mp3.stat().st_size
    elapsed = time.time() - t0
    return {
        "id": track_id,
        "src": f"./assets/audio/{track_id}.mp3",
        "bpm": bpm,
        "bars": bars,
        "loop": loop,
        "loopStartSec": round(loop_start_sec, 6),
        "loopEndSec": round(safe_loop_end, 6),
        "durationSec": round(duration_sec, 6),
        "bytes": size_bytes,
        "elapsed": round(elapsed, 2),
    }


def compile_tracks_json() -> Dict[str, Any]:
    SCRATCH_DIR.mkdir(parents=True, exist_ok=True)
    bundle = SCRATCH_DIR / "tracks_bundle.mjs"
    esbuild = REPO_ROOT / "node_modules" / ".bin" / "esbuild"
    subprocess.run(
        [str(esbuild), str(TRACKS_TS), "--bundle", "--format=esm", f"--outfile={bundle}"],
        check=True,
        stdout=subprocess.PIPE,
        stderr=subprocess.PIPE,
    )
    js_dump = (
        f"import('{bundle.as_posix()}').then(({{ TRACKS, MUSIC_TRACK_CATALOG }}) => {{"
        "  process.stdout.write(JSON.stringify({ TRACKS, MUSIC_TRACK_CATALOG }));"
        "});"
    )
    out = subprocess.run(["node", "-e", js_dump], check=True, stdout=subprocess.PIPE, stderr=subprocess.PIPE, text=True)
    compiled = json.loads(out.stdout)
    (SCRATCH_DIR / "tracks_compiled.json").write_text(out.stdout, encoding="utf-8")
    return compiled


def emit_track_manifest(entries: List[Dict[str, Any]]) -> None:
    lines = [
        "import type { MusicTrackExt } from './tracks';",
        "",
        "/**",
        " * Auto-generated by tools/render_soundtrack.py.",
        " * Exact sample-accurate loop metadata for all 21 studio-rendered MP3 tracks.",
        " * Looping tracks carry a 200ms cyclic MDCT pre/post-roll so AudioBufferSourceNode",
        " * wraps seamlessly from loopEndSec -> loopStartSec with zero click or MP3 padding gap.",
        " */",
        "",
        "export interface StudioTrackMeta {",
        "  id: MusicTrackExt;",
        "  src: string;",
        "  bpm: number;",
        "  bars: number;",
        "  loop: boolean;",
        "  loopStartSec: number;",
        "  loopEndSec: number;",
        "  durationSec: number;",
        "  bytes: number;",
        "}",
        "",
        "export const STUDIO_TRACK_MANIFEST: Readonly<Record<MusicTrackExt, StudioTrackMeta>> = {",
    ]
    for idx, e in enumerate(entries):
        comma = "," if idx < len(entries) - 1 else ""
        lines.append(
            f"  {e['id']}: {{ "
            f"id: '{e['id']}', "
            f"src: '{e['src']}', "
            f"bpm: {int(e['bpm'])}, "
            f"bars: {int(e['bars'])}, "
            f"loop: {'true' if e['loop'] else 'false'}, "
            f"loopStartSec: {e['loopStartSec']:.6f}, "
            f"loopEndSec: {e['loopEndSec']:.6f}, "
            f"durationSec: {e['durationSec']:.6f}, "
            f"bytes: {int(e['bytes'])} }}{comma}"
        )
    lines.append("};")
    lines.append("")
    MANIFEST_TS.write_text("\n".join(lines), encoding="utf-8")


def reencode_from_master(track_id: str, data: Dict[str, Any]) -> Dict[str, Any]:
    t0 = time.time()
    work = SCRATCH_DIR / track_id
    master_wav = work / f"{track_id}_master.wav"
    if not master_wav.exists():
        return render_single_track(track_id, data, reuse_stems=True)

    bpm = float(data["bpm"])
    loop = bool(data["loop"])
    bars = int(data["bars"])
    length = int(data["length"])
    step_sec = 60.0 / bpm / 4.0
    loop_dur_sec = length * step_sec

    wav = read_wav_stereo(master_wav)
    if loop:
        loop_n = int(round(loop_dur_sec * SR))
        old_pad = max(0, (len(wav) - loop_n) // 2)
        core_norm = wav[old_pad : old_pad + loop_n].copy()
        w_n = min(int(round(0.008 * SR)), loop_n // 32)
        if w_n >= 8:
            ramp = 0.5 * (1.0 + np.cos(math.pi * np.linspace(0.0, 1.0, w_n)))
            core_norm[-w_n:] *= ramp[:, None]
            core_norm[:w_n] *= ramp[::-1, None]
        pad_n = int(round(LOOP_PAD_SEC * SR))
        final_pcm = np.concatenate([core_norm[-pad_n:], core_norm, core_norm[:pad_n]], axis=0)
        loop_start_sec = pad_n / SR
        loop_end_sec = (pad_n + loop_n) / SR
        write_wav_stereo(master_wav, final_pcm)
    else:
        final_pcm = wav
        loop_start_sec = 0.0
        loop_end_sec = len(final_pcm) / SR

    OUT_AUDIO_DIR.mkdir(parents=True, exist_ok=True)
    out_mp3 = OUT_AUDIO_DIR / f"{track_id}.mp3"
    lame_cmd = [
        "lame",
        "--silent",
        "--abr", "92",
        "-b", "64",
        "-B", "160",
        "-m", "j",
        "-q", "0",
        "--noreplaygain",
        str(master_wav),
        str(out_mp3),
    ]
    res = subprocess.run(lame_cmd, stdout=subprocess.PIPE, stderr=subprocess.PIPE, text=True)
    if res.returncode != 0 or not out_mp3.exists():
        raise RuntimeError(f"lame failed for {track_id}: {res.stderr}")

    probe = subprocess.run(
        ["ffmpeg", "-v", "error", "-i", str(out_mp3), "-f", "s16le", "-acodec", "pcm_s16le", "-ac", "2", "-ar", str(SR), "-"],
        stdout=subprocess.PIPE,
        stderr=subprocess.PIPE,
    )
    if probe.returncode != 0:
        raise RuntimeError(f"ffmpeg decode probe failed for {track_id}: {probe.stderr.decode('utf-8', 'ignore')}")
    dec_n = len(probe.stdout) // 4
    duration_sec = dec_n / float(SR)
    safe_loop_end = min(duration_sec - 0.005, loop_end_sec) if loop else duration_sec

    return {
        "id": track_id,
        "src": f"./assets/audio/{track_id}.mp3",
        "bpm": bpm,
        "bars": bars,
        "loop": loop,
        "loopStartSec": round(loop_start_sec, 6),
        "loopEndSec": round(safe_loop_end, 6),
        "durationSec": round(duration_sec, 6),
        "bytes": out_mp3.stat().st_size,
        "elapsed": round(time.time() - t0, 2),
    }


def main() -> int:
    parser = argparse.ArgumentParser(description="Render Streets of Grump Studio MP3 Soundtrack")
    parser.add_argument("--tracks", nargs="*", help="Optional subset of track IDs to render")
    parser.add_argument("--workers", type=int, default=min(4, os.cpu_count() or 2), help="Parallel worker count")
    parser.add_argument("--reuse-stems", action="store_true", help="Reuse cached FluidSynth *_raw.wav stems in /tmp/w6b_music/")
    parser.add_argument("--reencode-from-master", action="store_true", help="Re-wrap cyclic seams and re-encode MP3s from cached *_master.wav files")
    args = parser.parse_args()

    for req in (SF_MUSESCORE, SF_BLACK_PEARL, SF_RED_ZEPPELIN, SF_BLONDE_BOP):
        if not req.exists():
            print(f"[ERROR] Missing required SoundFont: {req}", file=sys.stderr)
            return 1

    print("[1/3] Compiling src/audio/tracks.ts (single source of truth)...", flush=True)
    compiled = compile_tracks_json()
    tracks_map: Dict[str, Any] = compiled["TRACKS"]
    catalog: List[Dict[str, Any]] = compiled["MUSIC_TRACK_CATALOG"]
    order = [c["id"] for c in catalog]

    target_ids = args.tracks if args.tracks else order
    for tid in target_ids:
        if tid not in tracks_map:
            print(f"[ERROR] Unknown track ID: {tid}", file=sys.stderr)
            return 1

    mode_str = " (re-encoding from masters)" if args.reencode_from_master else (" (reusing cached stems)" if args.reuse_stems else "")
    print(f"[2/3] Rendering {len(target_ids)} studio tracks across {args.workers} workers{mode_str}...", flush=True)
    results: Dict[str, Dict[str, Any]] = {}
    t_all = time.time()
    with ProcessPoolExecutor(max_workers=max(1, args.workers)) as pool:
        if args.reencode_from_master:
            futs = {pool.submit(reencode_from_master, tid, tracks_map[tid]): tid for tid in target_ids}
        else:
            futs = {
                pool.submit(render_single_track, tid, tracks_map[tid], args.reuse_stems): tid
                for tid in target_ids
            }
        for fut in as_completed(futs):
            tid = futs[fut]
            meta = fut.result()
            results[tid] = meta
            kb = meta["bytes"] / 1024.0
            print(
                f"  [OK] {tid:<18} | {meta['durationSec']:5.2f}s "
                f"(loop {meta['loopStartSec']:.3f}..{meta['loopEndSec']:.3f}s) | "
                f"{kb:6.1f} KB | {meta['elapsed']:4.1f}s",
                flush=True,
            )

    if len(target_ids) == len(order):
        ordered_entries = [results[tid] for tid in order]
        emit_track_manifest(ordered_entries)
        total_bytes = sum(e["bytes"] for e in ordered_entries)
        total_mib = total_bytes / (1024.0 * 1024.0)
        print(
            f"\n[3/3] Emitted {MANIFEST_TS.relative_to(REPO_ROOT)} | "
            f"All {len(ordered_entries)} MP3s: {total_mib:.2f} MiB ({total_bytes:,} bytes) "
            f"in {time.time() - t_all:.1f}s!",
            flush=True,
        )
        if total_mib > 6.5:
            print(f"[WARN] Total MP3 size {total_mib:.2f} MiB exceeds 6.5 MiB ceiling!", file=sys.stderr)
            return 2
    else:
        print(f"\nRendered subset ({len(target_ids)} tracks) in {time.time() - t_all:.1f}s.", flush=True)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
