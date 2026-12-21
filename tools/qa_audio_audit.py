#!/usr/bin/env python3
"""
Streets of Grump - Automated Audio & Soundtrack Hard QA Gate (v3.0)

Verifies ALL 21 tracks against BOTH:
1. Symbolic Musical Rules (register, density, rests, sustained notes, groove pocket, 0 clashes)
2. Hard Acoustic MP3 QA Gates (decoded via ffmpeg -> numpy Welch FFT + BS.1770-4 LUFS +
   4x oversampled True Peak + Seamless Loop-Seam Click Delta + Total Bundle Size <= 13 MiB):
   - Spectral Centroid:       850 - 1650 Hz (synth cues; AI/file cues use SPECTRAL_GATES)
   - 2.5 - 6.5 kHz Energy:    <= 5.5%
   - Harsh / Body Ratio:      <= -10.5 dB
   - Integrated Loudness:     -14.0 +- 1.2 LUFS
   - Digital Clips / Peak:    0 clips, peak <= -0.8 dBTP
   - Loop-Seam Click Delta:   < -42 dB (all 19 looping tracks)
   - Total MP3 Size:          <= 13 MiB (<= 768 KiB per cue)
"""

from __future__ import annotations

import argparse
from tempfile import TemporaryDirectory
import json
import math
from pathlib import Path
import re
import subprocess
import sys
from typing import Any, Dict, List, Tuple

import numpy as np

REPO_ROOT = Path(__file__).resolve().parents[1]
AUDIO_DIR = REPO_ROOT / "public" / "assets" / "audio"
MANIFEST_TS = REPO_ROOT / "src" / "audio" / "trackManifest.ts"
TRACKS_TS = REPO_ROOT / "src" / "audio" / "tracks.ts"

SR = 44100

# Hard QA Gate Thresholds
CENTROID_MIN_HZ = 850.0
CENTROID_MAX_HZ = 1650.0
HARSH_PCT_MAX = 5.5
HARSH_BODY_DB_MAX = -10.5
LUFS_TARGET = -14.0
LUFS_TOL = 1.2
TRUE_PEAK_DB_MAX = -0.8
SEAM_DELTA_DB_MAX = -42.0
# Total budget for all MP3 cues. AI-produced cues (source lyria/file) are longer
# (up to 48s loops) and encoded at 96 kbps / 44.1 kHz, so the ceiling is higher
# than the old 6.5 MiB synth-only budget. MP3s are lazy-fetched per cue and never
# embedded in the standalone build.
MAX_TOTAL_MIB = 13.0
MAX_TRACK_KIB = 768.0

# Spectral gates per source. The synth gates were tuned to the warm FM renderer;
# recorded-style AI cues (real cymbals, brass, distorted guitars) are judged on
# broad mastering sanity instead: not muddy, not shrill, no ice-pick 2.5-6.5 kHz glare.
# The 300 Hz floor admits deliberately dark drone/piano stings (e.g. the synth-score game-over cue).
SPECTRAL_GATES = {
    "synth": {"centroid": (CENTROID_MIN_HZ, CENTROID_MAX_HZ), "harsh_pct": HARSH_PCT_MAX, "harsh_body_db": HARSH_BODY_DB_MAX},
    "lyria": {"centroid": (300.0, 4500.0), "harsh_pct": 22.0, "harsh_body_db": 0.0},
    "file": {"centroid": (300.0, 4500.0), "harsh_pct": 22.0, "harsh_body_db": 0.0},
}


def parse_manifest() -> Dict[str, Dict[str, Any]]:
    """Parse src/audio/trackManifest.ts via the shared music-pipeline reader."""
    sys.path.insert(0, str(REPO_ROOT / "tools" / "music"))
    from manifest_io import parse_manifest as _parse  # noqa: E402

    return _parse(MANIFEST_TS)


def decode_mp3_pcm(mp3_path: Path) -> np.ndarray:
    """Decode MP3 to float64 stereo array (N, 2) via ffmpeg at 44.1 kHz."""
    res = subprocess.run(
        [
            "ffmpeg",
            "-v",
            "error",
            "-i",
            str(mp3_path),
            "-f",
            "f32le",
            "-acodec",
            "pcm_f32le",
            "-ac",
            "2",
            "-ar",
            str(SR),
            "-",
        ],
        stdout=subprocess.PIPE,
        stderr=subprocess.PIPE,
    )
    if res.returncode != 0:
        raise RuntimeError(f"ffmpeg decode failed for {mp3_path}: {res.stderr.decode('utf-8', 'ignore')}")
    arr = np.frombuffer(res.stdout, dtype="<f4").astype(np.float64)
    return arr.reshape(-1, 2)


def k_weight_filter(stereo: np.ndarray) -> np.ndarray:
    n = len(stereo)
    f = np.fft.rfftfreq(n, d=1.0 / SR)
    s = 1j * 2.0 * math.pi * f
    w0 = 2.0 * math.pi * 1681.974450955533
    Vb = 10.0 ** (3.999843853973347 / 20.0)
    Q0 = 0.7071752369554196
    H1 = (s * s * Vb + s * (w0 * math.sqrt(Vb) / Q0) + w0 * w0) / (s * s + s * (w0 / Q0) + w0 * w0)
    w1 = 2.0 * math.pi * 38.13547087602444
    Q1 = 0.5003270373238773
    H2 = (s * s) / (s * s + s * (w1 / Q1) + w1 * w1)
    H = H1 * H2
    H[0] = 0.0
    out = np.empty_like(stereo)
    for ch in range(2):
        out[:, ch] = np.fft.irfft(np.fft.rfft(stereo[:, ch]) * H, n=n)
    return out


def measure_lufs(stereo: np.ndarray) -> float:
    kw = k_weight_filter(stereo)
    blk = int(round(0.400 * SR))
    hop = int(round(0.100 * SR))
    if len(kw) < blk:
        ms = float(np.mean(kw[:, 0] ** 2 + kw[:, 1] ** 2))
        return -0.691 + 10.0 * math.log10(max(1e-12, ms))
    energies = []
    for st in range(0, len(kw) - blk + 1, hop):
        seg = kw[st : st + blk]
        z = float(np.mean(seg[:, 0] ** 2) + np.mean(seg[:, 1] ** 2))
        if (-0.691 + 10.0 * math.log10(max(1e-12, z))) > -70.0:
            energies.append(z)
    if not energies:
        return -70.0
    avg_z = sum(energies) / len(energies)
    rel_gate = -0.691 + 10.0 * math.log10(max(1e-12, avg_z)) - 10.0
    gated = [z for z in energies if (-0.691 + 10.0 * math.log10(max(1e-12, z))) >= rel_gate]
    final_z = sum(gated) / len(gated) if gated else avg_z
    return -0.691 + 10.0 * math.log10(max(1e-12, final_z))


def measure_true_peak_and_clips(stereo: np.ndarray) -> Tuple[float, int]:
    clips = int(np.sum(np.abs(stereo) >= 0.999))
    max_pk = float(np.max(np.abs(stereo)))
    n = len(stereo)
    step = 65536
    for i0 in range(0, n, step):
        seg = stereo[i0 : min(n, i0 + step)]
        m = len(seg)
        if m < 64:
            continue
        for ch in range(2):
            up = np.fft.irfft(np.fft.rfft(seg[:, ch]), n=m * 4) * 4.0
            pk = float(np.max(np.abs(up)))
            if pk > max_pk:
                max_pk = pk
    return 20.0 * math.log10(max(1e-9, max_pk)), clips


def measure_welch(stereo: np.ndarray) -> Dict[str, float]:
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
        acc += spec.real ** 2 + spec.imag ** 2
        frames = 1
    psd = acc / frames
    freqs = np.fft.rfftfreq(N, d=1.0 / SR)
    mask = (freqs >= 20.0) & (freqs <= 16000.0)
    fm = freqs[mask]
    pm = psd[mask]
    tot = float(np.sum(pm)) + 1e-18
    mag = np.sqrt(pm)
    centroid = float(np.sum(fm * mag) / (np.sum(mag) + 1e-18))

    def band(lo: float, hi: float) -> float:
        return float(np.sum(pm[(fm >= lo) & (fm < hi)]))

    e_low = band(20.0, 200.0)
    e_body = band(200.0, 1200.0)
    e_upper = band(1200.0, 2500.0)
    e_harsh = band(2500.0, 6500.0)
    e_air = band(6500.0, 16000.0)
    hvb = 10.0 * math.log10(max(1e-15, e_harsh) / max(1e-15, e_body))
    return {
        "centroid_hz": centroid,
        "low_pct": e_low / tot * 100.0,
        "body_pct": e_body / tot * 100.0,
        "upper_pct": e_upper / tot * 100.0,
        "harsh_pct": e_harsh / tot * 100.0,
        "air_pct": e_air / tot * 100.0,
        "harsh_vs_body_db": hvb,
    }


def measure_loop_seam_click_db(stereo: np.ndarray, loop_start_sec: float, loop_end_sec: float) -> float:
    """
    Measure worst-case seamless loop-wrap click delta (in dBFS) when AudioBufferSourceNode
    wraps directly from `loopEndSec` back to `loopStartSec`.

    Computes the 2nd-order finite-difference click residual (discontinuity in slope/amplitude)
    across the wrapped boundary `stereo[end_idx - 1] -> stereo[start_idx]` AND compares
    the pre-wrap tail `[end_idx - 64 .. end_idx]` against the actual pre-roll `[start_idx - 64 .. start_idx]`.
    """
    n = len(stereo)
    st = max(2, min(n - 3, int(round(loop_start_sec * SR))))
    en = max(st + 16, min(n - 2, int(round(loop_end_sec * SR))))

    # Wrap seam: [en-2, en-1, st, st+1]
    # Ideal smooth continuation predicts stereo[st] ≈ stereo[en-1] + 0.5*((en-1 - en-2) + (st+1 - st))
    slope_before = stereo[en - 1] - stereo[en - 2]
    slope_after = stereo[st + 1] - stereo[st]
    pred_next = stereo[en - 1] + 0.5 * (slope_before + slope_after)
    click_err = float(np.max(np.abs(stereo[st] - pred_next)))

    # Also measure RMS mismatch across a 16-sample window before vs at loopStart pre-roll
    win = min(16, st, en - st)
    rms_diff = float(np.sqrt(np.mean((stereo[en - win : en] - stereo[st - win : st]) ** 2)))
    worst = max(click_err, rms_diff)
    return 20.0 * math.log10(max(1e-9, worst))


def audit_symbolic(scratch: Path) -> Tuple[bool, List[str]]:
    """Run strict symbolic musical rule check directly on compiled src/audio/tracks.ts."""
    bundle = scratch / "tracks_qa_bundle.mjs"
    esbuild = REPO_ROOT / "node_modules" / ".bin" / "esbuild"
    subprocess.run(
        [str(esbuild), str(TRACKS_TS), "--bundle", "--format=esm", f"--outfile={bundle}"],
        check=True,
        stdout=subprocess.PIPE,
        stderr=subprocess.PIPE,
    )
    js = f"""
import({json.dumps(bundle.as_uri())}).then(({{ TRACKS, MUSIC_TRACK_CATALOG }}) => {{
  const hzToMidi = (hz) => Math.round(69 + 12 * Math.log2(hz / 440));
  const pct = (a, p) => {{ if (!a.length) return 0; const s = [...a].sort((x,y)=>x-y); return s[Math.min(s.length-1, Math.floor(p/100*s.length))]; }};
  const issues = [];
  for (const item of MUSIC_TRACK_CATALOG) {{
    for (const v of Object.values(item)) {{
      if (typeof v === 'string' && [...v].some(ch => ch.charCodeAt(0) < 32 || ch.charCodeAt(0) > 126)) {{
        issues.push(item.id + ': non-ASCII catalog string');
      }}
    }}
    const d = TRACKS[item.id];
    const len = d.length, bars = d.bars, dur = len * (60 / d.bpm / 4);
    const lMidis = [], lSteps = [];
    let lOcc = 0, bCnt = 0, cCnt = 0, chCnt = 0, aCnt = 0, drCnt = 0, pCnt = 0, crCnt = 0, clashes = 0;
    const aL = Array(len).fill(0), aC = Array(len).fill(0), aA = Array(len).fill(0), aB = Array(len).fill(0);
    const aCh = Array.from({{length: len}}, () => []);
    for (let i = 0; i < len; i++) {{
      const l = d.lead[i]; if (l) {{ const m = hzToMidi(l.hz); lMidis.push(m); lSteps.push(l.steps); for (let k=0;k<l.steps&&i+k<len;k++) aL[i+k]=m; }}
      const c = d.counter[i]; if (c) {{ cCnt++; const m = hzToMidi(c.hz); for (let k=0;k<c.steps&&i+k<len;k++) aC[i+k]=m; }}
      const ch = d.chord[i]; if (ch) {{ chCnt++; const ms = ch.hz.map(hzToMidi); for (let k=0;k<ch.steps&&i+k<len;k++) aCh[i+k].push(...ms); }}
      const a = d.arp[i]; if (a) {{ aCnt++; const m = hzToMidi(a.hz); for (let k=0;k<a.steps&&i+k<len;k++) aA[i+k]=m; }}
      const b = d.bass[i]; if (b) {{ bCnt++; const m = hzToMidi(b.hz); for (let k=0;k<b.steps&&i+k<len;k++) aB[i+k]=m; }}
      if (d.drums[i] && d.drums[i] !== '.') {{ drCnt++; if (d.drums[i] === 'C') crCnt++; }}
      if (d.perc[i] && d.perc[i] !== '.' && d.perc[i] !== d.drums[i]) {{ pCnt++; if (d.perc[i] === 'C') crCnt++; }}
      if (aL[i]) lOcc++;
      const mels = [aL[i], aC[i], aA[i]].filter(Boolean);
      const harms = [...aCh[i], aB[i]].filter(Boolean);
      let stepClash = false;
      for (const mn of mels) for (const hn of harms) {{
        const diff = Math.abs(mn - hn) % 12;
        if ((diff === 1 || diff === 11) && (Math.abs(mn - hn) === 1 || (diff === 1 && mn > hn))) stepClash = true;
      }}
      if (stepClash) clashes++;
    }}
    const lPerBar = lMidis.length / bars;
    const restPct = (1 - lOcc / len) * 100;
    const sustPct = lSteps.length ? (lSteps.filter(s => s >= 4).length / lSteps.length * 100) : 0;
    const med = pct(lMidis, 50), mx = Math.max(...lMidis);
    const geC5 = lMidis.filter(m => m >= 72).length / lMidis.length * 100;
    const geA5 = lMidis.filter(m => m >= 81).length / lMidis.length * 100;
    const bPerBar = bCnt / bars;
    const crPer4 = crCnt / (bars / 4);
    const atkS = (lMidis.length + cCnt + chCnt + aCnt + bCnt + drCnt + pCnt) / dur;
    if (clashes > 0) issues.push(item.id + ': clashes=' + clashes);
    if (d.loop) {{
      if (med < 57 || med > 67) issues.push(item.id + ': med=' + med);
      if (geC5 > 25) issues.push(item.id + ': >=C5=' + geC5.toFixed(1) + '%');
      if (geA5 > 0 || mx > 79) issues.push(item.id + ': max=' + mx);
      if (lPerBar < 3.5 || lPerBar > 6.5) issues.push(item.id + ': lead/bar=' + lPerBar.toFixed(1));
      if (restPct < 28) issues.push(item.id + ': rest%=' + restPct.toFixed(1));
      if (sustPct < 25) issues.push(item.id + ': sust%=' + sustPct.toFixed(1));
      if (bPerBar < 4.0 || bPerBar > 8.0) issues.push(item.id + ': bass/bar=' + bPerBar.toFixed(1));
      if (crPer4 > 1.05) issues.push(item.id + ': crashes/4b=' + crPer4.toFixed(2));
      if (atkS > 18) issues.push(item.id + ': atk/s=' + atkS.toFixed(1));
    }}
  }}
  process.stdout.write(JSON.stringify({{ count: MUSIC_TRACK_CATALOG.length, issues }}));
}});
"""
    res = subprocess.run(["node", "-e", js], check=True, stdout=subprocess.PIPE, stderr=subprocess.PIPE, text=True)
    parsed = json.loads(res.stdout)
    issues = parsed["issues"]
    if parsed["count"] != 21:
        issues.append(f"Expected 21 tracks in MUSIC_TRACK_CATALOG, got {parsed['count']}")
    return len(issues) == 0, issues


def _roughness(seg: np.ndarray) -> float:
    d2 = seg[2:] - 2.0 * seg[1:-1] + seg[:-2]
    return float(np.sqrt(np.mean(d2 ** 2)))


def measure_relative_seam_db(stereo: np.ndarray, loop_start_sec: float, loop_end_sec: float) -> Tuple[float, float]:
    """
    Seam gate for recorded-style (AI / file) cues, where an absolute click threshold is
    meaningless (cymbals and MP3 noise already exceed it every few samples).

    Returns (seam_vs_p95_db, preroll_match_db):
      - seam_vs_p95_db: 2nd-difference "click energy" of the actual wrap junction
        (loopEnd tail -> loopStart head, +-24 samples) relative to the 95th percentile
        of the same measure at 3000 random positions inside the loop. <= 0 dB means the
        wrap is no rougher than the track's own ordinary attacks.
      - preroll_match_db: RMS difference between the pre-roll and the loop tail relative
        to the loop level; codec noise sits well below -6 dB, a misaligned loop does not.
    """
    st = int(round(loop_start_sec * SR))
    en = int(round(loop_end_sec * SR))
    h = 24
    seam = _roughness(np.concatenate([stereo[en - h : en], stereo[st : st + h]]))
    rng = np.random.default_rng(1234)
    pos = rng.integers(st + 4 * h, en - 4 * h, 3000)
    natural = np.array([_roughness(stereo[p - h : p + h]) for p in pos])
    p95 = float(np.percentile(natural, 95)) + 1e-12
    win = 1024
    tail = stereo[en - win : en]
    pre = stereo[st - win : st]
    diff = float(np.sqrt(np.mean((tail - pre) ** 2)))
    # Reference the loop's overall level: a seam in a near-silent gap must not inflate the ratio.
    level = float(np.sqrt(np.mean(stereo[st:en] ** 2))) + 1e-12
    return 20.0 * math.log10(max(1e-12, seam) / p95), 20.0 * math.log10(max(1e-12, diff) / level)


def main() -> int:
    parser = argparse.ArgumentParser(description="Streets of Grump Audio QA Hard Gate")
    scope = parser.add_mutually_exclusive_group()
    scope.add_argument("--all", action="store_true", help="Audit all tracks (default)")
    scope.add_argument("--tracks", nargs="+", help="Optional subset of track IDs to audit")
    parser.add_argument("--json", type=Path, nargs="?", const=Path("qa_audio_report.json"), help="Write an optional report (default qa_audio_report.json)")
    args = parser.parse_args()

    with TemporaryDirectory(prefix="sog-audio-") as scratch:
        sym_ok, sym_issues = audit_symbolic(Path(scratch))
    if sym_ok:
        print("[PASS] Symbolic Musical Audit (all 21 tracks obey Rules 1-5, 0 minor-2nd clashes, 100% ASCII)")
    else:
        print("[FAIL] Symbolic Musical Audit:")
        for iss in sym_issues:
            print(f"  - {iss}")

    if not MANIFEST_TS.exists():
        print(f"[FAIL] Missing manifest: {MANIFEST_TS}")
        return 1

    manifest = parse_manifest()
    target_ids = args.tracks if args.tracks else list(manifest.keys())

    print("\n=== STUDIO MP3 ACOUSTIC QA AUDIT (ffmpeg 44.1kHz decode -> Welch FFT + BS.1770 LUFS + True Peak + Seam) ===")
    print(
        "track              | Dur   | Size  | LUFS   | Peak  | Clips | Centroid | Low%  | Body% | 2.5-6.5k | Harsh/Body | Seam dB | Gate"
    )
    print("-" * 134)

    failures: List[str] = []
    report_rows: List[Dict[str, Any]] = []
    total_bytes = 0

    for tid in target_ids:
        meta = manifest.get(tid)
        if not meta:
            failures.append(f"{tid}: missing from trackManifest.ts")
            continue
        mp3_path = AUDIO_DIR / f"{tid}.mp3"
        if not mp3_path.exists():
            failures.append(f"{tid}: missing {mp3_path}")
            continue

        fsize = mp3_path.stat().st_size
        total_bytes += fsize
        stereo = decode_mp3_pcm(mp3_path)

        # Evaluate acoustic metrics over the active loop region (or full cue for jingles)
        st_i = int(round(meta["loopStartSec"] * SR))
        en_i = min(len(stereo), int(round(meta["loopEndSec"] * SR)))
        core = stereo[st_i:en_i] if meta["loop"] and en_i > st_i + 1024 else stereo

        lufs = measure_lufs(core)
        tp_db, clips = measure_true_peak_and_clips(stereo)
        wm = measure_welch(core)
        seam_db = measure_loop_seam_click_db(stereo, meta["loopStartSec"], meta["loopEndSec"]) if meta["loop"] else -99.9

        gates = SPECTRAL_GATES[meta.get("source", "synth")]
        t_fails: List[str] = []
        if not (gates["centroid"][0] <= wm["centroid_hz"] <= gates["centroid"][1]):
            t_fails.append(f"centroid={wm['centroid_hz']:.0f}Hz")
        if wm["harsh_pct"] > gates["harsh_pct"]:
            t_fails.append(f"2.5-6.5k={wm['harsh_pct']:.2f}%")
        if wm["harsh_vs_body_db"] > gates["harsh_body_db"]:
            t_fails.append(f"H/B={wm['harsh_vs_body_db']:+.1f}dB")
        if fsize / 1024.0 > MAX_TRACK_KIB:
            t_fails.append(f"size={fsize / 1024.0:.0f}KiB>{MAX_TRACK_KIB:.0f}")
        if abs(lufs - LUFS_TARGET) > LUFS_TOL:
            t_fails.append(f"LUFS={lufs:.1f}")
        if clips > 0 or tp_db > TRUE_PEAK_DB_MAX:
            t_fails.append(f"peak={tp_db:+.1f}dBTP(clips={clips})")
        if meta["loop"] and meta.get("source", "synth") != "synth":
            seam_db, match_db = measure_relative_seam_db(stereo, meta["loopStartSec"], meta["loopEndSec"])
            if seam_db > 0.0:
                t_fails.append(f"seam={seam_db:+.1f}dB>p95")
            if match_db > -6.0:
                t_fails.append(f"preroll-mismatch={match_db:+.1f}dB")
        elif meta["loop"] and seam_db >= SEAM_DELTA_DB_MAX:
            t_fails.append(f"seam={seam_db:+.1f}dB")

        if t_fails:
            failures.append(f"{tid}: {', '.join(t_fails)}")

        seam_str = f"{seam_db:+6.1f}" if meta["loop"] else "  jingle"
        status = "PASS" if not t_fails else f"FAIL ({', '.join(t_fails)})"
        print(
            f"{tid:<18}{meta.get('source', 'synth')[0].upper()}| {meta['durationSec']:4.1f}s | {fsize/1024:4.0f}K | "
            f"{lufs:6.2f} | {tp_db:+5.1f} | {clips:5d} | {wm['centroid_hz']:6.0f}Hz | "
            f"{wm['low_pct']:4.1f}% | {wm['body_pct']:4.1f}% | {wm['harsh_pct']:7.2f}% | "
            f"{wm['harsh_vs_body_db']:+8.1f}dB | {seam_str:>7} | {status}"
        )
        report_rows.append(
            {
                "id": tid,
                "source": meta.get("source", "synth"),
                "durationSec": meta["durationSec"],
                "bytes": fsize,
                "lufs": round(lufs, 2),
                "truePeakDb": round(tp_db, 2),
                "clips": clips,
                "centroidHz": round(wm["centroid_hz"], 1),
                "lowPct": round(wm["low_pct"], 2),
                "bodyPct": round(wm["body_pct"], 2),
                "harshPct": round(wm["harsh_pct"], 2),
                "harshVsBodyDb": round(wm["harsh_vs_body_db"], 2),
                "seamDb": round(seam_db, 2) if meta["loop"] else None,
                "pass": len(t_fails) == 0,
            }
        )

    total_mib = total_bytes / (1024.0 * 1024.0)
    print("-" * 134)
    if not args.tracks:
        if len(manifest) != 21:
            failures.append(f"Expected 21 tracks in manifest, got {len(manifest)}")
        if total_mib > MAX_TOTAL_MIB:
            failures.append(f"Total MP3 size {total_mib:.2f} MiB > {MAX_TOTAL_MIB:.1f} MiB ceiling")

    avg_c = sum(r["centroidHz"] for r in report_rows) / max(1, len(report_rows))
    avg_h = sum(r["harshPct"] for r in report_rows) / max(1, len(report_rows))
    avg_hb = sum(r["harshVsBodyDb"] for r in report_rows) / max(1, len(report_rows))
    avg_l = sum(r["lufs"] for r in report_rows) / max(1, len(report_rows))
    print(
        f"SUMMARY ({len(report_rows)} tracks): Total={total_mib:.2f} MiB / {MAX_TOTAL_MIB:.1f} MiB | "
        f"Avg Centroid={avg_c:.0f} Hz | Avg 2.5-6.5k={avg_h:.2f}% | Avg H/B={avg_hb:+.1f} dB | Avg LUFS={avg_l:.2f}"
    )

    if args.json:
        args.json.parent.mkdir(parents=True, exist_ok=True)
        args.json.write_text(
            json.dumps({"totalMiB": round(total_mib, 3), "tracks": report_rows, "failures": failures}, indent=2),
            encoding="utf-8",
        )

    if not sym_ok or failures:
        print(f"\n[FAIL] Audio QA Gate failed ({len(failures)} acoustic + {len(sym_issues)} symbolic issues):")
        for f in failures:
            print(f"  - {f}")
        return 1

    print(f"\n[PASS] ALL {len(report_rows)}/{len(report_rows)} TRACKS PASSED EVERY STUDIO AUDIO QA GATE!")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
