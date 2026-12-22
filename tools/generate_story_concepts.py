#!/usr/bin/env python3
"""Generate Studio-only story concept art from assets-src/story-pitch/prompts.json.

Usage:
    OPENROUTER_API_KEY=... python3 tools/generate_story_concepts.py [--model ID] [--force] [shot ...]

Writes assets-src/story-pitch/art/<shot>.webp (4:3). Images come from OpenRouter. The key is read
from the environment only and is never printed or stored. Existing shots are skipped unless named explicitly or --force is given.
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
OUT = ROOT / "assets-src/story-pitch/art"
SPRITES = ROOT / "public/assets/sprites"
ART = ROOT / "public/assets/art"
DEFAULT_MODEL = "openai/gpt-image-2.6-sunburst"
BOSS_CELLS = {"sven": 160, "baki": 144, "yujiro": 160}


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
        elif name.startswith("shot:"):
            # An already approved scene keeps recurring rooms, outfits and vehicles consistent.
            out.append(Image.open(OUT / f"{name[5:]}.webp").convert("RGB"))
        else:
            size = BOSS_CELLS[name]
            out.append(sprite_plate(SPRITES / f"boss-{name}.png", (0, 0, size, size)))
    return out


def inline_part(img: Image.Image) -> dict:
    buf = io.BytesIO()
    img.save(buf, "PNG")
    url = "data:image/png;base64," + base64.b64encode(buf.getvalue()).decode()
    return {"type": "image_url", "image_url": {"url": url}}


def build_prompt(cfg: dict, shot: dict) -> str:
    style = "sheetStyle" if shot.get("sheet") else "lineupStyle" if shot.get("lineup") else "style"
    text = [cfg[style], shot["text"]]
    refs = shot.get("refs", [])
    if "heroes" in refs:
        text.append(cfg["heroes"])
    if shot.get("jk"):
        text.append(cfg["jk"])
    return "\n\n".join(text)


def generate(name: str, cfg: dict, model: str, key: str, out: Path) -> tuple:
    shot = cfg["shots"][name]
    body = {"model": model, "prompt": build_prompt(cfg, shot), "aspect_ratio": "4:3"}
    refs = [inline_part(i) for i in reference_images(shot.get("refs", []))]
    if refs:
        body["input_references"] = refs
    # GPT Image picks its size from quality; the others take an explicit resolution.
    body.update({"quality": "medium"} if model.startswith("openai/") else {"resolution": "1K"})
    req = urllib.request.Request(
        "https://openrouter.ai/api/v1/images",
        data=json.dumps(body).encode(),
        headers={"Content-Type": "application/json", "Authorization": f"Bearer {key}"},
    )
    last = "unknown error"
    start = time.time()
    for attempt in range(3):
        try:
            with urllib.request.urlopen(req, timeout=300) as res:
                data = json.load(res)
        except urllib.error.HTTPError as err:
            last = f"HTTP {err.code}: {err.read().decode(errors='replace')[:240]}"
            if err.code not in (429, 500, 502, 503):
                break
            time.sleep(8 * (attempt + 1))
            continue
        except (urllib.error.URLError, TimeoutError) as err:
            # The request may have been billed, so do not silently repeat it.
            last = str(err)
            break
        cost = float((data.get("usage") or {}).get("cost") or 0)
        for item in data.get("data") or []:
            if item.get("b64_json"):
                img = Image.open(io.BytesIO(base64.b64decode(item["b64_json"]))).convert("RGB")
                out.mkdir(parents=True, exist_ok=True)
                size = (960, round(960 * img.height / img.width))
                img.resize(size, Image.LANCZOS).save(out / f"{name}.webp", quality=84, method=6)
                return True, cost, f"OK   {name}  ${cost:.4f}  {time.time() - start:.0f}s"
        return False, cost, f"FAIL {name}: no image returned (${cost:.4f})"
    return False, 0.0, f"FAIL {name}: {last}"


def main() -> int:
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument("shots", nargs="*")
    ap.add_argument("--model", default=DEFAULT_MODEL)
    ap.add_argument("--out", type=Path, default=OUT, help="output folder, useful for comparing models")
    ap.add_argument("--force", action="store_true")
    args = ap.parse_args()
    key = os.environ.get("OPENROUTER_API_KEY")
    if not key:
        print("OPENROUTER_API_KEY is not set", file=sys.stderr)
        return 2
    cfg = json.loads(PROMPTS.read_text(encoding="utf-8"))
    unknown = [s for s in args.shots if s not in cfg["shots"]]
    if unknown:
        print(f"Unknown shots: {unknown}", file=sys.stderr)
        return 2
    todo = args.shots or [s for s in cfg["shots"] if args.force or not (args.out / f"{s}.webp").exists()]
    with ThreadPoolExecutor(max_workers=5) as pool:
        results = list(pool.map(lambda s: generate(s, cfg, args.model, key, args.out), todo))
    print("\n".join(r[2] for r in results))
    print(f"Total: ${sum(r[1] for r in results):.4f} for {sum(r[0] for r in results)} of {len(todo)} images ({args.model})")
    return 0 if all(r[0] for r in results) else 1


if __name__ == "__main__":
    sys.exit(main())
