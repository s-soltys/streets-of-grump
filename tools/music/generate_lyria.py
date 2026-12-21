#!/usr/bin/env python3
"""
Streets of Grump - Lyria music generator (Gemini API).

Reads assets-src/music/briefs.json and asks Google's Lyria models for raw takes:

    assets-src/music/takes/<track>/take-<n>.<mp3|wav>   (git-ignored cache)
    assets-src/music/takes/<track>/take-<n>.json        (prompt, model, timing, text parts)

The API key is read ONLY from the GEMINI_API_KEY environment variable and is never
written to disk or printed. Recommended invocation (key stays in your shell only):

    GEMINI_API_KEY="$(pbpaste)" python3 tools/music/generate_lyria.py --tracks title boss

Then pick/auto-pick a take and build game assets with tools/music/ingest_music.py.
"""

from __future__ import annotations

import argparse
import base64
import json
import os
import sys
import time
import urllib.error
import urllib.request
from concurrent.futures import ThreadPoolExecutor, as_completed
from pathlib import Path
from typing import Any, Dict, List, Optional, Tuple

REPO_ROOT = Path(__file__).resolve().parents[2]
BRIEFS = REPO_ROOT / "assets-src" / "music" / "briefs.json"
TAKES_DIR = REPO_ROOT / "assets-src" / "music" / "takes"
API_ROOT = "https://generativelanguage.googleapis.com/v1beta/models"

# Models that accept responseFormat -> WAV over REST (lossless source for ingest).
WAV_CAPABLE = {"lyria-4"}


def load_briefs() -> Dict[str, Any]:
    return json.loads(BRIEFS.read_text(encoding="utf-8"))


def resolve_brief(briefs: Dict[str, Any], tid: str) -> Dict[str, Any]:
    merged = dict(briefs.get("defaults", {}))
    merged.update(briefs["tracks"][tid])
    merged["id"] = tid
    return merged


def build_prompt(briefs: Dict[str, Any], b: Dict[str, Any]) -> str:
    parts = [b["prompt"].strip()]
    if b.get("loop", True):
        parts.append(briefs.get("loopPrompt", ""))
        parts.append(f"Length: about {int(b.get('targetSec', 60))} seconds.")
    else:
        parts.append(briefs.get("jinglePrompt", ""))
        parts.append(f"The phrase lasts about {int(b.get('targetSec', 6))} seconds.")
    parts.append(briefs.get("aestheticPrompt", ""))
    chip = b.get("chip")
    if chip:
        parts.append(briefs.get("chipPresets", {}).get(chip, {}).get("prompt", ""))
    parts.append(briefs.get("globalPrompt", ""))
    return " ".join(p for p in parts if p)


def call_lyria(model: str, prompt: str, api_key: str, timeout: float = 330.0) -> Tuple[bytes, str, List[str], Dict[str, Any]]:
    body: Dict[str, Any] = {"contents": [{"parts": [{"text": prompt}]}]}
    if model in WAV_CAPABLE:
        body["generationConfig"] = {"responseFormat": {"audio": {"mimeType": "AUDIO_WAV"}}}
    req = urllib.request.Request(
        f"{API_ROOT}/{model}:generateContent",
        data=json.dumps(body).encode("utf-8"),
        headers={"x-goog-api-key": api_key, "Content-Type": "application/json"},
        method="POST",
    )
    with urllib.request.urlopen(req, timeout=timeout) as res:
        payload = json.loads(res.read().decode("utf-8"))
    cands = payload.get("candidates") or []
    if not cands:
        raise RuntimeError(f"no candidates (promptFeedback={payload.get('promptFeedback')})")
    parts = (cands[0].get("content") or {}).get("parts") or []
    audio: Optional[Tuple[bytes, str]] = None
    texts: List[str] = []
    for p in parts:
        inline = p.get("inlineData") or p.get("inline_data")
        if inline and inline.get("data"):
            audio = (base64.b64decode(inline["data"]), inline.get("mimeType") or inline.get("mime_type") or "")
        elif p.get("text"):
            texts.append(p["text"])
    if audio is None:
        raise RuntimeError(f"no audio part (finishReason={cands[0].get('finishReason')}, text={texts[:1]})")
    meta = {"finishReason": cands[0].get("finishReason"), "usage": payload.get("usageMetadata")}
    return audio[0], audio[1], texts, meta


def ext_for(mime: str, data: bytes) -> str:
    m = mime.lower()
    if "wav" in m or data[:4] == b"RIFF":
        return "wav"
    if "flac" in m:
        return "flac"
    return "mp3"


def next_take_index(track_dir: Path) -> int:
    used = [int(p.stem.split("-")[1]) for p in track_dir.glob("take-*.json") if p.stem.split("-")[1].isdigit()]
    return max(used, default=0) + 1


def generate_take(briefs: Dict[str, Any], tid: str, idx: int, api_key: str, retries: int = 2) -> str:
    b = resolve_brief(briefs, tid)
    model = b.get("model", "lyria-4")
    prompt = build_prompt(briefs, b)
    track_dir = TAKES_DIR / tid
    track_dir.mkdir(parents=True, exist_ok=True)
    last_err = ""
    for attempt in range(retries + 1):
        t0 = time.time()
        try:
            data, mime, texts, meta = call_lyria(model, prompt, api_key)
        except urllib.error.HTTPError as e:
            detail = e.read().decode("utf-8", "ignore")[:300]
            last_err = f"HTTP {e.code}: {detail}"
            if e.code in (400, 401, 403):
                break
        except Exception as e:  # network / timeout / malformed
            last_err = f"{type(e).__name__}: {e}"
        else:
            ext = ext_for(mime, data)
            out = track_dir / f"take-{idx}.{ext}"
            out.write_bytes(data)
            sidecar = {
                "track": tid,
                "take": idx,
                "model": model,
                "prompt": prompt,
                "mimeType": mime,
                "file": out.name,
                "bytes": len(data),
                "seconds": round(time.time() - t0, 1),
                "createdAt": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime()),
                "text": texts,
                **meta,
            }
            (track_dir / f"take-{idx}.json").write_text(json.dumps(sidecar, indent=2), encoding="utf-8")
            return f"[OK]   {tid} take-{idx} ({model}, {len(data) / 1024:.0f} KiB {ext}, {sidecar['seconds']}s)"
        time.sleep(3 * (attempt + 1))
    return f"[FAIL] {tid} take-{idx} ({model}): {last_err}"


def main() -> int:
    ap = argparse.ArgumentParser(description="Generate raw music takes with Google Lyria")
    ap.add_argument("--tracks", nargs="*", help="Track ids (default: all lyria-sourced briefs)")
    ap.add_argument("--takes", type=int, help="Takes per track (default: brief/defaults value)")
    ap.add_argument("--missing-only", action="store_true", help="Skip tracks that already have >= the requested takes")
    ap.add_argument("--workers", type=int, default=6)
    ap.add_argument("--dry-run", action="store_true", help="Print prompts, call nothing")
    args = ap.parse_args()

    briefs = load_briefs()
    ids = args.tracks or [t for t in briefs["tracks"] if resolve_brief(briefs, t).get("source") == "lyria"]
    unknown = [t for t in ids if t not in briefs["tracks"]]
    if unknown:
        print(f"Unknown track ids: {unknown}", file=sys.stderr)
        return 2

    jobs: List[Tuple[str, int]] = []
    for tid in ids:
        b = resolve_brief(briefs, tid)
        want = args.takes or int(b.get("takes", 1))
        track_dir = TAKES_DIR / tid
        have = len(list(track_dir.glob("take-*.json"))) if track_dir.exists() else 0
        n = max(0, want - have) if args.missing_only else want
        start = next_take_index(track_dir) if track_dir.exists() else 1
        jobs.extend((tid, start + k) for k in range(n))
        if args.dry_run:
            print(f"--- {tid} [{b.get('model')}] x{n}\n{build_prompt(briefs, b)}\n")

    if args.dry_run or not jobs:
        print(f"{len(jobs)} request(s) planned.")
        return 0

    api_key = os.environ.get("GEMINI_API_KEY", "").strip()
    if not api_key:
        print("GEMINI_API_KEY is not set (see docs/MUSIC_PIPELINE.md for the safe way to provide it).", file=sys.stderr)
        return 2

    print(f"Requesting {len(jobs)} take(s) with {args.workers} worker(s)...")
    fails = 0
    with ThreadPoolExecutor(max_workers=max(1, args.workers)) as pool:
        futs = [pool.submit(generate_take, briefs, tid, idx, api_key) for tid, idx in jobs]
        for f in as_completed(futs):
            line = f.result()
            fails += line.startswith("[FAIL]")
            print(line, flush=True)
    print(f"Done: {len(jobs) - fails} ok, {fails} failed.")
    return 1 if fails else 0


if __name__ == "__main__":
    raise SystemExit(main())
