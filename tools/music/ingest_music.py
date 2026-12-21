#!/usr/bin/env python3
"""
Streets of Grump - music ingest: raw take -> game-ready seamless MP3 + manifest.

For every brief whose source is `lyria` or `file` (assets-src/music/briefs.json):

  1. Pick a raw take: brief `take` pin > music.lock.json pin > best auto-score
     (lyria takes live in the git-ignored cache assets-src/music/takes/<id>/;
      `file` briefs point at a committed file, e.g. assets-src/music/inbox/<id>.wav).
  2. Loops: find the most self-similar loop window (spectral self-similarity over
     beat-length context on both sides of the seam), align the seam to the sample,
     and fold the tail into the pre-loop audio with a short constant-gain crossfade.
     Jingles: trim leading silence and cut at the first natural decay.
  3. Normalize to the brief's integrated loudness (BS.1770) and run a cyclic
     look-ahead peak limiter (the loop is limited as a ring, so the seam stays clean).
  4. Add the 200ms cyclic pre/post-roll used by the runtime, encode MP3 with an
     "AI-generated" provenance comment, and write public/assets/audio/<id>.mp3.
  5. Rewrite src/audio/trackManifest.ts (other sources preserved) and
     assets-src/music/music.lock.json (take hash + loop points, reproducible).

Usage:
    python3 tools/music/ingest_music.py                 # all AI/file cues
    python3 tools/music/ingest_music.py --tracks boss   # one cue
    python3 tools/music/ingest_music.py --tracks boss --take 2
    python3 tools/music/ingest_music.py --list          # takes + scores, writes nothing
"""

from __future__ import annotations

import argparse
import hashlib
import importlib.util
import json
import math
import re
import subprocess
import sys
from pathlib import Path
from typing import Any, Dict, List, Optional, Tuple

import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parent))
from manifest_io import emit_manifest, parse_manifest  # noqa: E402
from generate_lyria import build_prompt  # noqa: E402

REPO_ROOT = Path(__file__).resolve().parents[2]
MUSIC_SRC = REPO_ROOT / "assets-src" / "music"
BRIEFS = MUSIC_SRC / "briefs.json"
TAKES_DIR = MUSIC_SRC / "takes"
LOCK = MUSIC_SRC / "music.lock.json"
AUDIO_DIR = REPO_ROOT / "public" / "assets" / "audio"

SR = 44100
ROLL_SEC = 0.2
HOP = 1024
NFFT = 2048

_spec = importlib.util.spec_from_file_location("qa_audio_audit", REPO_ROOT / "tools" / "qa_audio_audit.py")
assert _spec and _spec.loader
qa = importlib.util.module_from_spec(_spec)
_spec.loader.exec_module(qa)


# ----------------------------------------------------------------------------- io

def load_json(path: Path, default: Any) -> Any:
    return json.loads(path.read_text(encoding="utf-8")) if path.exists() else default


def resolve_brief(briefs: Dict[str, Any], tid: str) -> Dict[str, Any]:
    merged = dict(briefs.get("defaults", {}))
    merged.update(briefs["tracks"][tid])
    merged["id"] = tid
    return merged


def decode(path: Path) -> np.ndarray:
    res = subprocess.run(
        ["ffmpeg", "-v", "error", "-i", str(path), "-f", "f32le", "-acodec", "pcm_f32le", "-ac", "2", "-ar", str(SR), "-"],
        stdout=subprocess.PIPE,
        stderr=subprocess.PIPE,
    )
    if res.returncode != 0:
        raise RuntimeError(f"decode failed for {path}: {res.stderr.decode('utf-8', 'ignore')}")
    return np.frombuffer(res.stdout, dtype="<f4").astype(np.float64).reshape(-1, 2)


def encode_mp3(stereo: np.ndarray, out: Path, kbps: int, comment: str) -> None:
    pcm = np.clip(stereo, -1.0, 1.0).astype("<f4").tobytes()
    res = subprocess.run(
        [
            "ffmpeg", "-v", "error", "-y",
            "-f", "f32le", "-ar", str(SR), "-ac", "2", "-i", "-",
            "-map_metadata", "-1", "-metadata", f"comment={comment}",
            "-c:a", "libmp3lame", "-b:a", f"{kbps}k", "-ar", str(SR), str(out),
        ],
        input=pcm,
        stdout=subprocess.PIPE,
        stderr=subprocess.PIPE,
    )
    if res.returncode != 0:
        raise RuntimeError(f"encode failed: {res.stderr.decode('utf-8', 'ignore')}")


def sha256(path: Path) -> str:
    return hashlib.sha256(path.read_bytes()).hexdigest()


# ------------------------------------------------------------------------ takes

def list_takes(tid: str, brief: Dict[str, Any]) -> List[Dict[str, Any]]:
    if brief.get("source") == "file":
        p = REPO_ROOT / brief["file"]
        return [{"take": 1, "path": p, "sidecar": {}}] if p.exists() else []
    d = TAKES_DIR / tid
    out = []
    for sc in sorted(d.glob("take-*.json"), key=lambda p: int(p.stem.split("-")[1])):
        meta = load_json(sc, {})
        audio = d / meta.get("file", "")
        if audio.is_file():
            out.append({"take": int(sc.stem.split("-")[1]), "path": audio, "sidecar": meta})
    return out


def sidecar_bpm(sidecar: Dict[str, Any]) -> Optional[float]:
    for t in sidecar.get("text", []):
        m = re.search(r"bpm:\s*([0-9.]+)", t)
        if m:
            return float(m.group(1))
    return None


# ------------------------------------------------------------------- loop search

def band_features(mono: np.ndarray) -> np.ndarray:
    n_frames = 1 + (len(mono) - NFFT) // HOP
    idx = np.arange(NFFT)[None, :] + HOP * np.arange(n_frames)[:, None]
    frames = mono[idx] * np.hanning(NFFT)[None, :]
    mag = np.abs(np.fft.rfft(frames, axis=1)) ** 2
    freqs = np.fft.rfftfreq(NFFT, 1.0 / SR)
    edges = np.geomspace(40.0, 16000.0, 49)
    bands = np.stack([mag[:, (freqs >= lo) & (freqs < hi)].sum(axis=1) for lo, hi in zip(edges[:-1], edges[1:])], axis=1)
    feat = np.log1p(bands * 1e4)
    feat -= feat.mean(axis=0, keepdims=True)
    feat /= np.linalg.norm(feat, axis=1, keepdims=True) + 1e-9
    return feat


def find_loop(stereo: np.ndarray, min_sec: float, max_sec: float) -> Tuple[int, int, float]:
    """Return (start_sample, end_sample, score in [-1, 1]) of the most seamless loop window."""
    mono = stereo.mean(axis=1)
    feat = band_features(mono)
    n = len(feat)
    sim = feat @ feat.T
    fps = SR / HOP
    wb, wa = int(1.5 * fps), int(3.0 * fps)
    head_guard, tail_guard = int(1.0 * fps), int(1.0 * fps)
    dur_frames = n
    max_start = int(dur_frames * 0.45)
    lo, hi = int(min_sec * fps), min(int(max_sec * fps), n - wb - wa - tail_guard - head_guard)
    best = (-2.0, 0, 0)
    win = wb + wa
    for d in range(lo, hi + 1):
        diag = np.diagonal(sim, offset=d)  # diag[i] = sim[i, i + d]
        cs = np.concatenate([[0.0], np.cumsum(diag)])
        s_lo = max(wb, head_guard)
        s_hi = min(max_start, n - d - wa - tail_guard)
        if s_hi < s_lo:
            continue
        s = np.arange(s_lo, s_hi + 1)
        scores = (cs[s + wa] - cs[s - wb]) / win
        # Mild preference for longer loops (less audible repetition in-game).
        scores = scores + 0.03 * (d / max(1, hi))
        i = int(np.argmax(scores))
        if scores[i] > best[0]:
            best = (float(scores[i]), int(s[i]), int(s[i] + d))
    score, s_f, e_f = best
    if score < -1.5:
        raise RuntimeError("no loop window fits the requested length range")
    return refine_seam(mono, s_f * HOP + NFFT // 2, e_f * HOP + NFFT // 2) + (score,)


def refine_seam(mono: np.ndarray, s: int, e: int, half: int = 1024, search: int = HOP) -> Tuple[int, int]:
    """Shift the loop end so the waveform around it best matches the waveform around the start."""
    ref = mono[s - half : s + half]
    seg = mono[e - search - half : e + search + half]
    if len(ref) < 2 * half or len(seg) < 2 * half + 2 * search:
        return s, e
    corr = np.correlate(seg, ref, mode="valid")
    energy = np.convolve(seg ** 2, np.ones(2 * half), mode="valid")
    ncorr = corr / (np.sqrt(energy * float(np.dot(ref, ref))) + 1e-12)
    k = int(np.argmax(ncorr))
    return s, e - search + k


def snap_to_onset(stereo: np.ndarray, s: int, e: int, reach_sec: float = 0.3) -> Tuple[int, int]:
    """Slide the whole (s, e) window by the same offset so the seam lands on a transient attack.

    Shifting both points equally keeps the aligned content, while a seam that coincides
    with a drum/note onset masks the unavoidable codec-noise switch at the wrap.
    """
    mono = stereo.mean(axis=1)
    hp = np.diff(mono, prepend=mono[0])  # crude high-pass: attacks dominate
    blk = int(0.005 * SR)
    reach = int(reach_sec * SR)
    lo, hi = max(s - reach, int(0.3 * SR)), min(s + reach, s + (len(mono) - e) - blk * 4)
    if hi <= lo + blk * 4:
        return s, e
    seg = hp[lo - blk * 4 : hi + blk * 4]
    n = len(seg) // blk
    energy = np.log10(np.mean(seg[: n * blk].reshape(n, blk) ** 2, axis=1) + 1e-12)
    flux = np.zeros(n)
    flux[4:] = energy[4:] - energy[:-4].copy()  # rise vs 20ms earlier
    flux[:4] = -9.0
    flux[-4:] = -9.0
    k = int(np.argmax(flux))
    if flux[k] < 0.4:  # no clear attack nearby: keep the similarity-optimal seam
        return s, e
    new_s = lo - blk * 4 + k * blk - blk  # a hair before the attack begins
    delta = new_s - s
    return s + delta, e + delta


def build_loop_body(stereo: np.ndarray, s: int, e: int, xf: int) -> np.ndarray:
    body = stereo[s:e].copy()
    xf = min(xf, s, len(body) // 4)
    t = 0.5 - 0.5 * np.cos(np.linspace(0.0, math.pi, xf))[:, None]
    body[-xf:] = stereo[e - xf : e] * (1.0 - t) + stereo[s - xf : s] * t
    return body


# --------------------------------------------------------------------- jingles

def rms_env(mono: np.ndarray, win: int) -> np.ndarray:
    n = len(mono) // win
    return np.sqrt(np.mean(mono[: n * win].reshape(n, win) ** 2, axis=1) + 1e-12)


def cut_jingle(stereo: np.ndarray, target_sec: float) -> Tuple[np.ndarray, bool]:
    mono = stereo.mean(axis=1)
    above = np.nonzero(np.abs(mono) > 10 ** (-50 / 20))[0]
    start = max(0, int(above[0]) - int(0.005 * SR)) if len(above) else 0
    x = stereo[start:]
    win = int(0.05 * SR)
    env_db = 20 * np.log10(rms_env(x.mean(axis=1), win))
    ref = float(np.percentile(env_db[: int(target_sec * 20)], 95)) if len(env_db) else -20.0
    lo, hi = int(target_sec * 0.6 * 20), min(len(env_db) - 6, int(target_sec * 2.2 * 20))
    natural = False
    cut_blk = None
    for i in range(lo, max(lo, hi)):
        if np.all(env_db[i : i + 6] < ref - 30.0):
            cut_blk, natural = i, True
            break
    if cut_blk is None:
        a, b = int(target_sec * 0.8 * 20), min(len(env_db), int(target_sec * 1.6 * 20))
        cut_blk = a + int(np.argmin(env_db[a:b])) if b > a else int(target_sec * 20)
    cut = min(len(x), cut_blk * win + win)
    out = x[:cut].copy()
    fade = int((0.12 if natural else 0.8) * SR)
    fade = min(fade, len(out) // 3)
    out[-fade:] *= np.cos(np.linspace(0.0, math.pi / 2, fade))[:, None] ** 2
    return out, natural


# ------------------------------------------------------------- 16-bit era color

def _fft_resample(x: np.ndarray, n_out: int) -> np.ndarray:
    """Band-limited resample of a (N, 2) signal to n_out samples (whole-signal FFT)."""
    spec = np.fft.rfft(x, axis=0)
    k = n_out // 2 + 1
    out_spec = np.zeros((k, x.shape[1]), dtype=complex)
    m = min(k, spec.shape[0])
    out_spec[:m] = spec[:m]
    return np.fft.irfft(out_spec, n=n_out, axis=0) * (n_out / len(x))


def retro_color(stereo: np.ndarray, preset: Optional[Dict[str, Any]]) -> np.ndarray:
    """
    Push a hi-fi take toward a 16-bit console sound (applied before loop search).

    preset keys (all optional):
      width        stereo width (side gain), consoles mixed narrow
      drive        0..1 soft saturation (FM/DAC grit)
      lowpassHz    gentle 2nd-order roll-off (SNES Gaussian interpolation warmth)
      sampleRateHz playback rate of the "sound chip" (removes modern air)
      bits         DAC resolution at that rate (no dither, on purpose)
      zohMix       0..1 blend of zero-order-hold upsampling (Genesis PCM aliasing grit)
    """
    if not preset:
        return stereo
    x = stereo.copy()
    width = float(preset.get("width", 1.0))
    if width != 1.0:
        mid = 0.5 * (x[:, 0] + x[:, 1])
        side = 0.5 * (x[:, 0] - x[:, 1]) * width
        x = np.stack([mid + side, mid - side], axis=1)
    drive = float(preset.get("drive", 0.0))
    if drive > 0:
        g = 1.0 + 3.0 * drive
        x = np.tanh(g * x) / math.tanh(g)
    lp = float(preset.get("lowpassHz", 0.0))
    if lp > 0:
        spec = np.fft.rfft(x, axis=0)
        f = np.fft.rfftfreq(len(x), 1.0 / SR)
        spec *= (1.0 / np.sqrt(1.0 + (f / lp) ** 4))[:, None]
        x = np.fft.irfft(spec, n=len(x), axis=0)
    chip_sr = float(preset.get("sampleRateHz", 0.0))
    if 0 < chip_sr < SR:
        n_low = int(round(len(x) * chip_sr / SR))
        low = _fft_resample(x, n_low)
        bits = int(preset.get("bits", 16))
        if bits < 16:
            q = float(2 ** (bits - 1))
            low = np.round(np.clip(low, -1.0, 1.0) * q) / q
        smooth = _fft_resample(low, len(x))
        z = float(preset.get("zohMix", 0.0))
        if z > 0:
            idx = np.minimum((np.arange(len(x)) * (chip_sr / SR)).astype(np.int64), n_low - 1)
            x = (1.0 - z) * smooth + z * low[idx]
        else:
            x = smooth
    return x


def resolve_chip(brief: Dict[str, Any], briefs: Dict[str, Any]) -> Optional[Dict[str, Any]]:
    chip = brief.get("chip")
    if not chip:
        return None
    presets = briefs.get("chipPresets", {})
    if chip not in presets:
        raise KeyError(f"{brief['id']}: unknown chip preset {chip!r}")
    merged = dict(presets[chip].get("dsp", {}))
    merged.update(brief.get("dsp", {}))
    return merged


# ---------------------------------------------------------------- loudness/peak

def limiter(stereo: np.ndarray, ceil_db: float, block: int = 64, look_blocks: int = 4, release_ms: float = 120.0) -> np.ndarray:
    ceil = 10 ** (ceil_db / 20.0)
    peak = np.abs(stereo).max(axis=1)
    nb = int(math.ceil(len(peak) / block))
    pad = np.zeros(nb * block)
    pad[: len(peak)] = peak
    blk = pad.reshape(nb, block).max(axis=1)
    ahead = np.copy(blk)
    for k in range(1, look_blocks + 1):
        ahead[:-k] = np.maximum(ahead[:-k], blk[k:])
    for k in range(1, 2):
        ahead[k:] = np.maximum(ahead[k:], blk[:-k])
    target = np.minimum(1.0, ceil / np.maximum(ahead, 1e-9))
    rel = 1.0 - math.exp(-block / (release_ms * 1e-3 * SR))
    g = np.empty(nb)
    cur = 1.0
    for i in range(nb):
        t = target[i]
        cur = t if t < cur else cur + (t - cur) * rel
        g[i] = cur
    centers = (np.arange(nb) + 0.5) * block
    gs = np.interp(np.arange(len(peak)), centers, g)
    out = stereo * gs[:, None]
    return np.clip(out, -ceil, ceil)


def master(signal: np.ndarray, lufs_target: float, tp_db: float, cyclic: bool, margin_db: float = 0.6) -> Tuple[np.ndarray, float]:
    x = signal
    ceil = tp_db - margin_db  # sample-peak ceiling leaves room for inter-sample + MP3 overshoot
    for _ in range(3):
        lufs = qa.measure_lufs(x)
        x = x * 10 ** ((lufs_target - lufs) / 20.0)
        if cyclic:
            n = len(x)
            ring = limiter(np.concatenate([x, x, x]), ceil)
            x = ring[n : 2 * n]
        else:
            x = limiter(x, ceil)
    return x, qa.measure_lufs(x)


# --------------------------------------------------------------------- analysis

def analyse_take(take: Dict[str, Any], brief: Dict[str, Any]) -> Dict[str, Any]:
    stereo = retro_color(decode(take["path"]), brief.get("_dsp"))
    if brief.get("loop", True):
        s, e, score = find_loop(stereo, float(brief["minLoopSec"]), float(brief["maxLoopSec"]))
        return {"stereo": stereo, "start": s, "end": e, "score": score}
    _, natural = cut_jingle(stereo, float(brief["targetSec"]))
    return {"stereo": stereo, "score": 1.0 if natural else 0.0}


def ingest_track(tid: str, brief: Dict[str, Any], lock: Dict[str, Any], take_pin: Optional[int], list_only: bool) -> Optional[Dict[str, Any]]:
    takes = list_takes(tid, brief)
    if brief.get("source") == "lyria" and not brief.get("_anyPrompt"):
        # Only takes generated from the brief as it stands now: editing a prompt retires old takes.
        want = brief["_prompt"]
        takes = [t for t in takes if t["sidecar"].get("prompt") == want]
    if not takes:
        print(f"[SKIP] {tid}: no raw takes for the current brief (run tools/music/generate_lyria.py --tracks {tid})")
        return None
    explicit = take_pin or brief.get("take")
    pin = explicit or (lock.get(tid, {}).get("take") if not list_only else None)
    candidates = [t for t in takes if t["take"] == pin] if pin else takes
    if pin and not candidates:
        if explicit:
            print(f"[WARN] {tid}: pinned take {pin} is not a take of the current brief, auto-selecting")
        candidates = takes
    analysed = []
    for t in candidates:
        try:
            a = analyse_take(t, brief)
        except Exception as exc:  # broken / too-short take
            print(f"  {tid} take-{t['take']}: unusable ({exc})")
            continue
        analysed.append((t, a))
        if list_only or len(candidates) > 1:
            extra = f" loop={(a['end'] - a['start']) / SR:.1f}s" if "end" in a else ""
            print(f"  {tid} take-{t['take']}: score={a['score']:.3f}{extra}")
    if not analysed or list_only:
        return None
    take, a = max(analysed, key=lambda ta: ta[1]["score"])
    stereo = a["stereo"]
    kbps = int(brief["bitrateKbps"])
    model = take["sidecar"].get("model", "file")
    bpm = sidecar_bpm(take["sidecar"]) or float(brief["bpm"])
    beats_per_bar = 3 if "3/4" in brief.get("genre", "") else 4

    out = AUDIO_DIR / f"{tid}.mp3"
    src_kind = "file" if brief.get("source") == "file" else "lyria"
    comment = f"AI-generated music (Google Lyria {model})" if src_kind == "lyria" else "Imported music file"
    tp_target = float(brief["truePeakDb"])
    if brief.get("loop", True):
        a["start"], a["end"] = snap_to_onset(stereo, a["start"], a["end"])
        raw_body = build_loop_body(stereo, a["start"], a["end"], int(brief["crossfadeMs"] * SR / 1000))
    else:
        raw_body, _ = cut_jingle(stereo, float(brief["targetSec"]))
    margin = 0.6
    for _ in range(4):  # re-master until the *decoded MP3* meets the true-peak target
        if brief.get("loop", True):
            body, lufs = master(raw_body, float(brief["loudnessLufs"]), tp_target, cyclic=True, margin_db=margin)
            roll = int(ROLL_SEC * SR)
            final = np.concatenate([body[-roll:], body, body[:roll]])
            loop_start, loop_end = ROLL_SEC, ROLL_SEC + len(body) / SR
            loop_sec = len(body) / SR
        else:
            final, lufs = master(raw_body, float(brief["loudnessLufs"]), tp_target, cyclic=False, margin_db=margin)
            loop_start, loop_end = 0.0, len(final) / SR
            loop_sec = loop_end
        encode_mp3(final, out, kbps, comment)
        tp, _ = qa.measure_true_peak_and_clips(decode(out))
        if tp <= tp_target:
            break
        margin += (tp - tp_target) + 0.2
    bars = max(1, round(loop_sec / (beats_per_bar * 60.0 / bpm)))
    entry = {
        "id": tid,
        "src": f"./assets/audio/{tid}.mp3",
        "bpm": int(round(bpm)),
        "bars": bars,
        "loop": bool(brief.get("loop", True)),
        "loopStartSec": loop_start,
        "loopEndSec": loop_end,
        "durationSec": len(final) / SR,
        "bytes": out.stat().st_size,
        "source": src_kind,
    }
    lock[tid] = {
        "source": src_kind,
        "model": model,
        "take": take["take"],
        "rawSha256": sha256(take["path"]),
        "loopStartRawSec": round(a["start"] / SR, 6) if "start" in a else 0.0,
        "loopEndRawSec": round(a["end"] / SR, 6) if "end" in a else round(loop_sec, 6),
        "loopSec": round(loop_sec, 3),
        "score": round(a["score"], 4),
        "lufs": round(lufs, 2),
        "bytes": entry["bytes"],
        "chip": brief.get("chip", ""),
        "inspiration": brief.get("inspiration", ""),
        "genre": brief.get("genre", ""),
    }
    print(
        f"[OK]   {tid:<17} take-{take['take']} {model:<20} loop={loop_sec:5.1f}s score={a['score']:.3f} "
        f"LUFS={lufs:6.2f} {entry['bytes'] / 1024:5.0f} KiB"
    )
    return entry


def main() -> int:
    ap = argparse.ArgumentParser(description="Ingest raw music takes into game-ready MP3s")
    ap.add_argument("--tracks", nargs="*")
    ap.add_argument("--take", type=int, help="Pin a take number (requires exactly one --tracks id)")
    ap.add_argument("--reselect", action="store_true", help="Ignore lock-file pins and auto-pick again")
    ap.add_argument("--list", action="store_true", help="Score every cached take, write nothing")
    ap.add_argument("--any-prompt", action="store_true", help="Also consider takes generated from older prompts")
    args = ap.parse_args()

    briefs = load_json(BRIEFS, None)
    ids = args.tracks or [t for t in briefs["tracks"] if resolve_brief(briefs, t).get("source") in ("lyria", "file")]
    if args.take and len(ids) != 1:
        print("--take needs exactly one --tracks id", file=sys.stderr)
        return 2
    lock = {} if args.reselect else load_json(LOCK, {})
    manifest = parse_manifest()
    for tid in ids:
        brief = resolve_brief(briefs, tid)
        brief["_dsp"] = resolve_chip(brief, briefs)
        brief["_prompt"] = build_prompt(briefs, brief)
        brief["_anyPrompt"] = args.any_prompt
        entry = ingest_track(tid, brief, lock, args.take, args.list)
        if entry:
            manifest[tid] = entry
    if args.list:
        return 0

    order = list(briefs["tracks"].keys())
    ordered = [manifest[t] for t in order if t in manifest] + [m for t, m in manifest.items() if t not in order]
    emit_manifest(ordered)
    merged_lock = load_json(LOCK, {})
    merged_lock.update({t: lock[t] for t in ids if t in lock})
    LOCK.write_text(json.dumps(dict(sorted(merged_lock.items())), indent=2) + "\n", encoding="utf-8")
    total = sum(m["bytes"] for m in manifest.values())
    print(f"Manifest: {len(manifest)} cues, {total / 1048576:.2f} MiB total MP3.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
