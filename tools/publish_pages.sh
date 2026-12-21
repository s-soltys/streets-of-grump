#!/usr/bin/env bash
set -euo pipefail

REPO_SLUG="s-soltys/streets-of-grump"
WORKFLOW="deploy-pages.yml"

echo "==> GitHub Pages serves the gh-pages branch; ${WORKFLOW} builds main and publishes it there."
echo "==> Triggering ${WORKFLOW} on main..."
gh workflow run "${WORKFLOW}" --repo "${REPO_SLUG}" --ref main

echo "==> Workflow dispatched. Live URLs once deployed:"
echo "    Game   : https://s-soltys.github.io/streets-of-grump/"
echo "    Studio : https://s-soltys.github.io/streets-of-grump/studio/"
echo "    Music  : https://s-soltys.github.io/streets-of-grump/music-lab/"
