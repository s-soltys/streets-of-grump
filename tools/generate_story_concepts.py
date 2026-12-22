#!/usr/bin/env python3
"""Generate Studio-only story concept art from assets-src/story-pitch/prompts.json.

Usage:
    OPENROUTER_API_KEY=... python3 tools/generate_story_concepts.py [--model ID] [--force] [shot ...]

    python3 tools/generate_story_concepts.py --redraw [--backend agy|codex] [shot ...]

--redraw edits the picture that is already there with the shot's `redraw` text and the crew sheet
assets-src/sprites/cast/crew.webp, through the image tools of generate_cast.py, without extra cost. --jimothy is the second pass: image
models like to turn him into an ordinary raccoon, so it swaps only him for his exact drawing.

Writes assets-src/story-pitch/art/<shot>.webp (4:3). Images come from OpenRouter. The key is read
from the environment only and is never printed or stored. Existing shots are skipped unless named explicitly or --force is given.
"""
import argparse
import base64
import io
import json
import os
import sys
import tempfile
import time
import urllib.error
import urllib.request
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

from PIL import Image

from generate_cast import RUNNERS

ROOT = Path(__file__).resolve().parents[1]
PROMPTS = ROOT / "assets-src/story-pitch/prompts.json"
OUT = ROOT / "assets-src/story-pitch/art"
CREW = ROOT / "assets-src/sprites/cast/crew.webp"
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
            out.append(Image.open(CREW).convert("RGB"))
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


def jimothy_plate() -> Image.Image:
    """The one drawing that shows his real build: bottom row, first picture."""
    im = Image.open(CREW.with_name("jimothy.webp")).convert("RGB")
    return im.crop((0, im.height // 2, im.width // 4, im.height)).resize((768, round(768 * im.height * 2 / im.width)), Image.LANCZOS)


def redraw(name: str, cfg: dict, backend: str, raccoon: bool = False) -> bool:
    shot = cfg["shots"].get(name) or cfg["cast"][name]
    text = "\n\n".join([cfg["jimothyStyle"], shot["jimothy"]] if raccoon else [cfg["redrawStyle"], shot["redraw"], cfg["heroes"]])
    start = time.time()
    with tempfile.TemporaryDirectory(prefix="sog-scene-") as tmp:
        folder, path = Path(tmp), (OUT if name in cfg["shots"] else CREW.parent) / f"{name}.webp"
        before = Image.open(path).convert("RGB")
        before.save(folder / "reference.png")
        (jimothy_plate() if raccoon else Image.open(CREW).convert("RGB")).save(folder / "reference2.png")
        try:
            RUNNERS[backend](text, folder, ["reference.png", "reference2.png"])
            img = Image.open(folder / "result.png").convert("RGB")
            img.resize(before.size, Image.LANCZOS).save(path, quality=88, method=6)
            ok = True
        except Exception as err:  # noqa: BLE001 - one failed shot must not stop the queue
            print(f"     {name}: {type(err).__name__}")
            ok = False
    print(f"{'OK  ' if ok else 'FAIL'} {name:<22} {time.time() - start:4.0f}s", flush=True)
    return ok


def main() -> int:
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument("shots", nargs="*")
    ap.add_argument("--model", default=DEFAULT_MODEL)
    ap.add_argument("--out", type=Path, default=OUT, help="output folder, useful for comparing models")
    ap.add_argument("--force", action="store_true")
    ap.add_argument("--redraw", action="store_true")
    ap.add_argument("--jimothy", action="store_true", help="change only the raccoon, using his exact drawing")
    ap.add_argument("--backend", choices=["agy", "codex"], default="codex")
    args = ap.parse_args()
    if args.redraw or args.jimothy:
        cfg = json.loads(PROMPTS.read_text(encoding="utf-8"))
        todo = args.shots or [s for s, shot in cfg["shots"].items() if ("jimothy" if args.jimothy else "redraw") in shot]
        with ThreadPoolExecutor(max_workers=3) as pool:
            done = list(pool.map(lambda s: redraw(s, cfg, args.backend, args.jimothy), todo))
        print(f"{sum(done)} of {len(todo)} redrawn")
        return 0 if all(done) else 1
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
