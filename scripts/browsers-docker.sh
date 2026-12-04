#!/usr/bin/env bash
# Runs the real-browser suites inside the OFFICIAL Playwright image (supported OS libraries, no substituted system libraries).
# Usage: scripts/browsers-docker.sh [engine ...]   (default: chromium firefox webkit)   Needs Docker. The repo is copied, never modified.
set -euo pipefail
IMG="mcr.microsoft.com/playwright:v$(node -p "require('playwright-core/package.json').version")-noble"
ENGINES=("${@:-chromium firefox webkit}")
docker run --rm --ipc=host -v "$PWD":/src:ro -e FUZZ_SEED="${FUZZ_SEED:-20261204}" "$IMG" bash -c '
  set -e; mkdir /work && cd /src && tar cf - --exclude=.git --exclude=apps/playground/dist . | tar xf - -C /work && cd /work
  node -v; for b in '"${ENGINES[*]}"'; do echo "### $b"; NMD_BROWSER=$b PLAYWRIGHT_BROWSERS_PATH=/ms-playwright npx vitest run tests/browser 2>&1 | tail -n 14; done'
