#!/bin/sh
# Starts the dev server with the user-local Node on PATH (Turbopack spawns `node` itself).
export PATH="$HOME/.local/node/bin:$PATH"
cd "$(dirname "$0")/.." && exec npx next dev -p "${PORT:-3100}"
