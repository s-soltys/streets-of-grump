#!/usr/bin/env python3
"""
Bundle the compiled dist/ folder into a single self-contained HTML file
(dist-standalone/streets-of-grump.html) with all JS, CSS, PNG art, sprites,
and BMFont XML embedded inline so it can be downloaded and played offline.

Excludes:
  - /studio/-only assets (such as _qa_preview.png and unused backdrops)
  - assets/audio/*.mp3 (Option C Hybrid Audio): web / GitHub Pages / Pi Zero 2 W
    stream all 21 studio-rendered 96kbps MP3s on demand, while the offline
    single-file HTML stays cleanly < 15.0 MiB and automatically runs the rebuilt
    Warm Web Audio v3 engine with zero external dependencies.
"""

from pathlib import Path
import argparse
import base64
import subprocess
from tempfile import TemporaryDirectory
import json
import mimetypes
import re

ROOT = Path(__file__).resolve().parents[1]
OUT_DIR = ROOT / "dist-standalone"
OUT_DIR.mkdir(parents=True, exist_ok=True)
OUT_FILE = OUT_DIR / "streets-of-grump.html"

# Studio-only or legacy files not needed by the standalone runtime
STANDALONE_EXCLUDE_REL = {
    "assets/sprites/_qa_preview.png",
    "assets/art/cutscene-corvid.png",
}

# Only bg-corvid-sanctuary.png is active at runtime; any other legacy bg-*.png is excluded
ALLOWED_BG_ASSETS = {
    "bg-corvid-sanctuary.png",
}


def is_excluded_studio_audio(rel: str, name: str) -> bool:
    """Exclude assets/audio/*.mp3 from single-file Base64 embedding (Option C)."""
    return rel.startswith("assets/audio/") or name.lower().endswith(".mp3")


def should_exclude(rel: str, name: str) -> bool:
    if is_excluded_studio_audio(rel, name):
        return True
    if rel in STANDALONE_EXCLUDE_REL or name.startswith("_"):
        return True
    if rel.startswith("assets/art/bg-") and name not in ALLOWED_BG_ASSETS:
        return True
    return False


def mime_for(path: Path) -> str:
    ext = path.suffix.lower()
    if ext == ".png":
        return "image/png"
    if ext == ".xml":
        return "application/xml"
    if ext == ".jpg" or ext == ".jpeg":
        return "image/jpeg"
    guess, _ = mimetypes.guess_type(str(path))
    return guess or "application/octet-stream"


def export_html(dist: Path):
    index_html = (dist / "index.html").read_text(encoding="utf-8")

    # Inline CSS
    def replace_css(match):
        href = match.group(1).lstrip("./")
        css = (dist / href).read_text(encoding="utf-8")
        return f"<style>\n{css}\n</style>"

    html = re.sub(r'<link[^>]+rel="stylesheet"[^>]+href="([^"]+)"[^>]*/?>', replace_css, index_html)

    # Collect runtime assets under dist/assets/{art,sprites,font} and explicitly account for excluded audio MP3s
    manifest = {}
    skipped_studio = 0
    excluded_audio_count = 0
    excluded_audio_bytes = 0

    for sub in ["art", "sprites", "font", "audio"]:
        folder = dist / "assets" / sub
        if not folder.exists():
            continue
        for f in sorted(folder.rglob("*")):
            if not f.is_file():
                continue
            rel = f.relative_to(dist).as_posix()
            if is_excluded_studio_audio(rel, f.name):
                excluded_audio_count += 1
                excluded_audio_bytes += f.stat().st_size
                continue
            if should_exclude(rel, f.name):
                skipped_studio += 1
                continue
            b64 = base64.b64encode(f.read_bytes()).decode("ascii")
            manifest[rel] = {"mime": mime_for(f), "b64": b64}

    assert not any(k.startswith("assets/audio/") or k.endswith(".mp3") for k in manifest), (
        "Studio MP3 assets must never be embedded into standalone HTML!"
    )

    if excluded_audio_count > 0:
        audio_mib = excluded_audio_bytes / (1024 * 1024)
        print(
            f"excluded {excluded_audio_count} studio MP3s ({audio_mib:.2f} MiB) -> "
            f"offline HTML uses Warm Web Audio v3 automatically"
        )

    manifest_script = f"<script>window.__SOG_INLINE_ASSETS__ = {json.dumps(manifest)};</script>\n"

    # Inline module JS (insert manifest before it)
    def replace_js(match):
        src = match.group(1).lstrip("./")
        js = (dist / src).read_text(encoding="utf-8")
        # Escape </script> inside bundled JS if any
        js = js.replace("</script>", "<\\/script>")
        return f'{manifest_script}<script type="module">\n{js}\n</script>'

    html = re.sub(r'<script[^>]+type="module"[^>]+src="([^"]+)"[^>]*></script>', replace_js, html)

    OUT_FILE.write_text(html, encoding="utf-8")
    size_mib = OUT_FILE.stat().st_size / (1024 * 1024)
    print(
        f"Wrote {OUT_FILE} ({size_mib:.2f} MiB, {len(manifest)} embedded assets, "
        f"{skipped_studio} studio-only skipped, {excluded_audio_count} studio MP3s excluded)"
    )


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description="Inline a production build as offline HTML")
    parser.add_argument("--build", action="store_true", help="Build in an isolated folder, preserving dist/ and Studio")
    args = parser.parse_args()
    if args.build:
        with TemporaryDirectory(prefix="sog-export-") as scratch:
            subprocess.run(
                ["npm", "run", "build:prod", "--", "--outDir", scratch],
                cwd=ROOT, check=True,
            )
            export_html(Path(scratch))
    else:
        export_html(ROOT / "dist")

