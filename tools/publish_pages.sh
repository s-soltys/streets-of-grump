#!/usr/bin/env bash
set -euo pipefail

REPO_SLUG="s-soltys/streets-of-grump-play"
REPO_URL="https://github.com/${REPO_SLUG}.git"
ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
DIST_DIR="${ROOT_DIR}/dist"

echo "==> Building game and /studio/ subpath..."
(cd "${ROOT_DIR}" && npm run verify)
touch "${DIST_DIR}/.nojekyll"

TMP_DIR="$(mktemp -d)"
trap 'rm -rf "${TMP_DIR}"' EXIT

echo "==> Preparing clean GitHub Pages artifact in ${TMP_DIR}..."
cp -a "${DIST_DIR}/." "${TMP_DIR}/"

# Refresh git credential helper via gh before pushing
gh auth status >/dev/null

git -C "${TMP_DIR}" init -b main
git -C "${TMP_DIR}" config user.name "$(git -C "${ROOT_DIR}" config user.name || echo 's-soltys')"
git -C "${TMP_DIR}" config user.email "$(git -C "${ROOT_DIR}" config user.email || echo 's-soltys@users.noreply.github.com')"
git -C "${TMP_DIR}" add -A
git -C "${TMP_DIR}" commit -m "chore: publish Streets of Grump build to GitHub Pages"
git -C "${TMP_DIR}" remote add origin "${REPO_URL}"
git -C "${TMP_DIR}" push -f origin main

echo "==> Ensuring GitHub Pages is enabled on ${REPO_SLUG}..."
if ! gh api "repos/${REPO_SLUG}/pages" >/dev/null 2>&1; then
  gh api -X POST "repos/${REPO_SLUG}/pages" -f "source[branch]=main" -f "source[path]=/"
else
  echo "GitHub Pages already enabled."
fi

echo "==> Published! Live URLs:"
echo "    Game   : https://s-soltys.github.io/streets-of-grump-play/"
echo "    Studio : https://s-soltys.github.io/streets-of-grump-play/studio/"
