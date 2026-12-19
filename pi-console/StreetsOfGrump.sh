#!/usr/bin/env bash
# ==============================================================================
# Streets of Grump: Rage of the Realms — RetroPie / EmulationStation Port Script
# Targets Raspberry Pi Zero 2 W (512MB RAM) & Waveshare GamePi / GPi Case setups
# ==============================================================================
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
GAME_DIR="${GAME_DIR:-$SCRIPT_DIR/dist}"
PORT="${PORT:-18080}"
PI_PERF_FLAGS="${PI_PERF_FLAGS:-piPerformanceMode:1}"
if [ -n "$PI_PERF_FLAGS" ]; then
  URL="http://127.0.0.1:${PORT}/index.html?ff=${PI_PERF_FLAGS}"
else
  URL="http://127.0.0.1:${PORT}/index.html"
fi

if [ ! -d "$GAME_DIR" ]; then
  echo "ERROR: Built game folder not found at $GAME_DIR"
  echo "Copy the compiled dist/ directory next to this script."
  exit 1
fi

# Start ultra-light Python static file server
python3 -m http.server "$PORT" --bind 127.0.0.1 --directory "$GAME_DIR" >/dev/null 2>&1 &
SERVER_PID=$!

cleanup() {
  if kill -0 "$SERVER_PID" 2>/dev/null; then
    kill "$SERVER_PID" 2>/dev/null || true
    wait "$SERVER_PID" 2>/dev/null || true
  fi
}
trap cleanup EXIT INT TERM

sleep 0.6

# Prefer WPE WebKit (`cog`) for low-RAM (~70MB) 60fps rendering on Pi Zero 2 W
if command -v cog >/dev/null 2>&1; then
  exec cog --platform=drm "$URL"
elif command -v chromium-browser >/dev/null 2>&1; then
  exec chromium-browser \
    --kiosk \
    --app="$URL" \
    --use-gl=egl \
    --enable-webgl \
    --ignore-gpu-blocklist \
    --disable-infobars \
    --no-first-run \
    --disable-session-crashed-bubble \
    --autoplay-policy=no-user-gesture-required \
    --window-size=320,240
else
  echo "Install 'cog' (recommended for Pi Zero 2 W) or 'chromium-browser' to launch."
  exit 1
fi
