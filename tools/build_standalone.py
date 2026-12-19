#!/usr/bin/env python3
"""
Bundle the compiled dist/ folder into a single self-contained HTML file
(dist-standalone/streets-of-grump.html) with all JS, CSS, PNG art, sprites,
and BMFont XML embedded inline so it can be downloaded and played offline.

Excludes /studio/-only assets (such as _qa_preview.png and unused backdrops)
to keep the offline single-file build lean.
"""

from pathlib import Path
import base64
import json
import mimetypes
import re

ROOT = Path("/home/antigravity/streets-of-grump")
DIST = ROOT / "dist"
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


def should_exclude(rel: str, name: str) -> bool:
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


def main():
    index_html = (DIST / "index.html").read_text(encoding="utf-8")

    # Inline CSS
    def replace_css(match):
        href = match.group(1).lstrip("./")
        css = (DIST / href).read_text(encoding="utf-8")
        return f"<style>\n{css}\n</style>"

    html = re.sub(r'<link[^>]+rel="stylesheet"[^>]+href="([^"]+)"[^>]*/?>', replace_css, index_html)

    # Collect runtime assets under dist/assets/{art,sprites,font}
    manifest = {}
    skipped = 0
    for sub in ["art", "sprites", "font"]:
        folder = DIST / "assets" / sub
        if not folder.exists():
            continue
        for f in sorted(folder.rglob("*")):
            if not f.is_file():
                continue
            rel = f.relative_to(DIST).as_posix()
            if should_exclude(rel, f.name):
                skipped += 1
                continue
            b64 = base64.b64encode(f.read_bytes()).decode("ascii")
            manifest[rel] = {"mime": mime_for(f), "b64": b64}

    manifest_script = f"<script>window.__SOG_INLINE_ASSETS__ = {json.dumps(manifest)};</script>\n"

    # Inline module JS (insert manifest before it)
    def replace_js(match):
        src = match.group(1).lstrip("./")
        js = (DIST / src).read_text(encoding="utf-8")
        # Escape </script> inside bundled JS if any
        js = js.replace("</script>", "<\\/script>")
        return f'{manifest_script}<script type="module">\n{js}\n</script>'

    html = re.sub(r'<script[^>]+type="module"[^>]+src="([^"]+)"[^>]*></script>', replace_js, html)

    OUT_FILE.write_text(html, encoding="utf-8")
    size_mb = OUT_FILE.stat().st_size / (1024 * 1024)
    print(f"Wrote {OUT_FILE} ({size_mb:.2f} MB, {len(manifest)} embedded assets, {skipped} studio-only skipped)")


if __name__ == "__main__":
    main()
