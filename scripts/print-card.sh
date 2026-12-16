#!/usr/bin/env bash
# Exports the fold card as print-ready 300 dpi PNGs (needs the dev server on :5199).
# Usage: scripts/print-card.sh [out-dir]
set -euo pipefail
out="${1:-print-out}"
mkdir -p "$out"
here="$(cd "$(dirname "$0")" && pwd)"
s=(--session lc3d-print)
agent-browser "${s[@]}" set viewport 1524 724 3
agent-browser "${s[@]}" open "http://localhost:5199/"
agent-browser "${s[@]}" wait 2500
for side in inside outside dieline; do
  agent-browser "${s[@]}" eval "window.__printSide='$side'; $(cat "$here/print-layout.js")"
  agent-browser "${s[@]}" wait 800
  agent-browser "${s[@]}" screenshot "$out/thiep-$side.png"
done
agent-browser "${s[@]}" close
