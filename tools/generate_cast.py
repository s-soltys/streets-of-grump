#!/usr/bin/env python3
"""Generate cast and stage source art from assets-src/sprites/cast/prompts.json.

    python3 tools/generate_cast.py [--floor 24] [--backend auto|agy|codex|openrouter] [job ...]

Backends, in order of preference for `auto`:
  agy         Antigravity CLI, only while its weekly Gemini quota is above --floor percent
  codex       Codex CLI with its built-in image tool
  openrouter  OPENROUTER_API_KEY from the environment (billed per image)

Finished jobs are skipped unless named. Every run is logged with the quota before and after.
"""
import argparse
import base64
import io
import json
import os
import re
import subprocess
import sys
import tempfile
import threading
import time
import urllib.request
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

from PIL import Image

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / "assets-src/sprites/cast"
SHOTS = ROOT / "assets-src/story-pitch/art"
OPENROUTER_MODEL = "openai/gpt-image-2.6-sunburst"
log_lock = threading.Lock()


def agy_left() -> int:
    text = subprocess.run(["agy", "usage"], capture_output=True, text=True, timeout=60).stdout
    match = re.search(r"Gemini Models\s+Weekly Limit Remaining\s+(\d+)%", text)
    return int(match.group(1)) if match else 0


def prompt_for(cfg: dict, job: dict) -> str:
    text = cfg[job["kind"]].format(**job)
    if job.get("style"):
        text += "\n" + cfg["style" + job["style"].capitalize()]
    if "key" in job:
        text += "\n" + cfg["key"][job["key"]] + cfg["keyTail"]
    return text


def frame_grid(name: str, frames: list) -> Image.Image:
    """Single frames of a finished 120 px sheet as a 4x2 grid on the green screen."""
    sheet = Image.open(ROOT / f"public/assets/sprites/{name}.png").convert("RGBA")
    grid = Image.new("RGBA", (480, 240), (0, 255, 0, 255))
    for i, frame in enumerate(frames):
        row, col = divmod(frame, sheet.width // 120)
        grid.alpha_composite(sheet.crop((col * 120, row * 120, col * 120 + 120, row * 120 + 120)), (i % 4 * 120, i // 4 * 120))
    return grid.convert("RGB").resize((1920, 960), Image.NEAREST)


def load_reference(ref: str, crop: list | None) -> Image.Image:
    kind, name = ref.split(":", 1)
    if kind == "file":
        return Image.open(ROOT / name).convert("RGB")
    path = {"shot": SHOTS / f"{name}.webp", "cast": OUT / f"{name}.webp", "art": ROOT / f"public/assets/art/{name}.png",
            "sheet": ROOT / f"public/assets/sprites/{name}.png"}[kind]
    im = Image.open(path).convert("RGBA")
    im = Image.alpha_composite(Image.new("RGBA", im.size, (128, 128, 128, 255)), im).convert("RGB")
    if crop:
        x0, y0, x1, y1 = crop
        im = im.crop((int(x0 * im.width), int(y0 * im.height), int(x1 * im.width), int(y1 * im.height)))
    if kind == "sheet":
        im = im.resize((im.width * 5, im.height * 5), Image.NEAREST)
    return im


def write_reference(job: dict, folder: Path) -> list:
    """Save the reference pictures and return their file names."""
    if job.get("frames"):  # redraw finished frames; `look` is an approved picture of the new design
        frame_grid(job["sheet"], job["frames"]).save(folder / "reference.png")
        if not job.get("look"):
            return ["reference.png"]
        load_reference(job["look"], job.get("lookCrop")).save(folder / "reference2.png")
        return ["reference.png", "reference2.png"]
    if not job.get("ref"):
        return []
    im = load_reference(job["ref"], job.get("crop"))
    if job.get("ref2"):  # second subject, pasted to the right at the same height
        other = load_reference(job["ref2"], job.get("crop2"))
        im = im.resize((round(im.width * 720 / im.height), 720))
        other = other.resize((round(other.width * 720 / other.height), 720))
        both = Image.new("RGB", (im.width + other.width, 720))
        both.paste(im, (0, 0))
        both.paste(other, (im.width, 0))
        im = both
    im.save(folder / "reference.png")
    return ["reference.png"]


def brief(prompt: str, refs: list) -> str:
    ref = f"Use {' and '.join(refs)} in the current folder as the image reference: keep that design and style. " if refs else ""
    return (
        f"Use your image generation tool exactly ONCE. {ref}Save the result as result.png in the current folder. "
        "Do not write code, do not draw it yourself, do not explore other folders, do not make variants, "
        f"do not retry for quality. If the tool runs in the background, wait: you are only done once result.png exists.\n\nImage prompt:\n{prompt}"
    )


def run_agy(prompt: str, folder: Path, refs: list) -> None:
    subprocess.run(
        ["agy", "--model", "gemini-4-carbon-low", "--mode", "accept-edits", "--print-timeout", "8m", "--new-project",
         "-p", brief(prompt, refs)],
        cwd=folder, capture_output=True, timeout=540, check=False)


def run_codex(prompt: str, folder: Path, refs: list) -> None:
    cmd = ["codex", "exec", "--skip-git-repo-check", "--sandbox", "workspace-write", "-c", "model_reasoning_effort=low"]
    for ref in refs:
        cmd += ["-i", ref]
    subprocess.run([*cmd, "--", brief(prompt, refs)], cwd=folder, capture_output=True,
                   stdin=subprocess.DEVNULL, timeout=600, check=False)


def run_openrouter(prompt: str, folder: Path, refs: list) -> None:
    body = {"model": OPENROUTER_MODEL, "prompt": prompt, "aspect_ratio": "16:9", "quality": "medium"}
    if refs:
        data = [base64.b64encode((folder / ref).read_bytes()).decode() for ref in refs]
        body["input_references"] = [{"type": "image_url", "image_url": {"url": f"data:image/png;base64,{d}"}} for d in data]
    req = urllib.request.Request(
        "https://openrouter.ai/api/v1/images", data=json.dumps(body).encode(),
        headers={"Content-Type": "application/json", "Authorization": f"Bearer {os.environ['OPENROUTER_API_KEY']}"})
    with urllib.request.urlopen(req, timeout=300) as res:
        data = json.load(res)
    Image.open(io.BytesIO(base64.b64decode(data["data"][0]["b64_json"]))).save(folder / "result.png")


RUNNERS = {"agy": run_agy, "codex": run_codex, "openrouter": run_openrouter}


def run_job(name: str, cfg: dict, backend: str, floor: int) -> bool:
    job = cfg["jobs"][name]
    ref = job.get("ref") or ""
    if ref.startswith("cast:") and not (OUT / f"{ref[5:]}.webp").exists():
        print(f"SKIP {name}: waiting for {ref}", flush=True)
        return False
    before = agy_left() if backend in ("auto", "agy") else None
    use = backend
    if backend == "auto":
        use = "agy" if before > floor else "codex"
    elif backend == "agy" and before <= floor:
        print(f"STOP {name}: Antigravity quota at {before}%", flush=True)
        return False
    start = time.time()
    with tempfile.TemporaryDirectory(prefix="sog-cast-") as tmp:
        folder = Path(tmp)
        try:
            RUNNERS[use](prompt_for(cfg, job), folder, write_reference(job, folder))
            result = folder / "result.png"
            ok = result.exists()
            if ok:
                im = Image.open(result).convert("RGBA")  # some models return real transparency
                back = {"green": (0, 255, 0, 255), "magenta": (255, 0, 255, 255)}.get(job.get("key"), (0, 0, 0, 255))
                Image.alpha_composite(Image.new("RGBA", im.size, back), im).convert("RGB").save(OUT / f"{name}.webp", quality=92, method=6)
        except Exception as err:  # noqa: BLE001 - one failed job must not stop the queue
            ok = False
            print(f"     {name}: {type(err).__name__}", flush=True)
    with log_lock:
        print(f"{'OK  ' if ok else 'FAIL'} {name:<26} {use:<10} {time.time() - start:4.0f}s"
              + (f"  quota before {before}%" if before is not None else ""), flush=True)
    return ok


def main() -> int:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("jobs", nargs="*")
    ap.add_argument("--backend", choices=["auto", *RUNNERS], default="auto")
    ap.add_argument("--floor", type=int, default=24)
    ap.add_argument("--parallel", type=int, default=2)
    args = ap.parse_args()
    cfg = json.loads((OUT / "prompts.json").read_text(encoding="utf-8"))
    todo = args.jobs or [j for j in cfg["jobs"] if not (OUT / f"{j}.webp").exists()]
    with ThreadPoolExecutor(max_workers=args.parallel) as pool:
        done = list(pool.map(lambda j: run_job(j, cfg, args.backend, args.floor), todo))
    print(f"{sum(done)} of {len(todo)} done")
    return 0 if all(done) else 1


if __name__ == "__main__":
    sys.exit(main())
