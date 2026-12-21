#!/usr/bin/env python3
"""Generate Studio-only story concept art from assets-src/story-pitch/prompts.json.

Usage:
    GEMINI_API_KEY=... python3 tools/generate_story_concepts.py [--model ID] [--force] [shot ...]

Writes src/studio/storyArt/<shot>.webp (4:3). The key is read from the environment only and is
never printed or stored. Existing shots are skipped unless named explicitly or --force is given.
"""
import argparse
import base64
import io
import json
import os
import sys
import time
import urllib.error
import urllib.request
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

from PIL import Image

ROOT = Path(__file__).resolve().parents[1]
PROMPTS = ROOT / "assets-src/story-pitch/prompts.json"
OUT = ROOT / "src/studio/storyArt"
SPRITES = ROOT / "public/assets/sprites"
ART = ROOT / "public/assets/art"
BOSS_CELLS = {"conehead": 160, "sven": 160, "baki": 144, "yujiro": 160}


def sprite_plate(path: Path, box: tuple) -> Image.Image:
    cell = Image.open(path).convert("RGBA").crop(box)
    cell = cell.resize((cell.width * 3, cell.height * 3), Image.NEAREST)
    plate = Image.new("RGB", cell.size, (70, 72, 84))
    plate.paste(cell, (0, 0), cell)
    return plate


def reference_images(names: list) -> list:
    out = []
    for name in names:
        if name == "heroes":
            plates = [sprite_plate(SPRITES / f"hero-{h}.png", (0, 120, 120, 240)) for h in ("danny", "brian", "arin")]
            sheet = Image.new("RGB", (sum(p.width for p in plates), plates[0].height))
            x = 0
            for plate in plates:
                sheet.paste(plate, (x, 0))
                x += plate.width
            out.append(sheet)
        else:
            size = BOSS_CELLS[name]
            out.append(sprite_plate(SPRITES / f"boss-{name}.png", (0, 0, size, size)))
    return out


def inline_part(img: Image.Image) -> dict:
    buf = io.BytesIO()
    img.save(buf, "PNG")
    return {"inlineData": {"mimeType": "image/png", "data": base64.b64encode(buf.getvalue()).decode()}}


def build_parts(cfg: dict, shot: dict) -> list:
    text = [cfg["lineupStyle"] if shot.get("lineup") else cfg["style"], shot["text"]]
    refs = shot.get("refs", [])
    if "heroes" in refs:
        text.append(cfg["heroes"])
    if shot.get("jk"):
        text.append(cfg["jk"])
    return [inline_part(i) for i in reference_images(refs)] + [{"text": "\n\n".join(text)}]


def generate(name: str, cfg: dict, model: str, key: str) -> str:
    body = {
        "contents": [{"role": "user", "parts": build_parts(cfg, cfg["shots"][name])}],
        "generationConfig": {"responseModalities": ["IMAGE"], "imageConfig": {"aspectRatio": "4:3", "imageSize": "1K"}},
    }
    req = urllib.request.Request(
        f"https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent",
        data=json.dumps(body).encode(),
        headers={"Content-Type": "application/json", "x-goog-api-key": key},
    )
    last = "unknown error"
    for attempt in range(4):
        try:
            with urllib.request.urlopen(req, timeout=240) as res:
                data = json.load(res)
        except urllib.error.HTTPError as err:
            last = f"HTTP {err.code}: {err.read().decode(errors='replace')[:200]}"
            if err.code not in (429, 500, 503):
                break
            time.sleep(8 * (attempt + 1))
            continue
        except (urllib.error.URLError, TimeoutError) as err:
            last = str(err)
            continue
        cand = (data.get("candidates") or [{}])[0]
        for part in cand.get("content", {}).get("parts", []):
            if "inlineData" in part:
                img = Image.open(io.BytesIO(base64.b64decode(part["inlineData"]["data"]))).convert("RGB")
                OUT.mkdir(parents=True, exist_ok=True)
                img.resize((960, round(960 * img.height / img.width)), Image.LANCZOS).save(OUT / f"{name}.webp", quality=84, method=6)
                return f"OK   {name}"
        last = f"no image ({cand.get('finishReason') or data.get('promptFeedback')})"
    return f"FAIL {name}: {last}"


def main() -> int:
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument("shots", nargs="*")
    ap.add_argument("--model", default="gemini-3.1-flash-image")
    ap.add_argument("--force", action="store_true")
    args = ap.parse_args()
    key = os.environ.get("GEMINI_API_KEY")
    if not key:
        print("GEMINI_API_KEY is not set", file=sys.stderr)
        return 2
    cfg = json.loads(PROMPTS.read_text(encoding="utf-8"))
    unknown = [s for s in args.shots if s not in cfg["shots"]]
    if unknown:
        print(f"Unknown shots: {unknown}", file=sys.stderr)
        return 2
    todo = args.shots or [s for s in cfg["shots"] if args.force or not (OUT / f"{s}.webp").exists()]
    with ThreadPoolExecutor(max_workers=5) as pool:
        results = list(pool.map(lambda s: generate(s, cfg, args.model, key), todo))
    print("\n".join(results))
    return 1 if any(r.startswith("FAIL") for r in results) else 0


if __name__ == "__main__":
    sys.exit(main())
