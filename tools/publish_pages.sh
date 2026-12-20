#!/usr/bin/env bash
set -euo pipefail

REPO_SLUG="s-soltys/streets-of-grump"
WORKFLOW="deploy-pages.yml"

echo "==> GitHub Pages now publishes directly from ${REPO_SLUG} via GitHub Actions."
echo "==> Triggering ${WORKFLOW} on main..."
gh workflow run "${WORKFLOW}" --repo "${REPO_SLUG}" --ref main

echo "==> Workflow dispatched. Live URLs once deployed:"
echo "    Game   : https://s-soltys.github.io/streets-of-grump/"
echo "    Studio : https://s-soltys.github.io/streets-of-grump/studio/"
