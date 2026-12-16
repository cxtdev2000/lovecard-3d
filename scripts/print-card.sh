#!/usr/bin/env bash
# Exports the fold card as print-ready 300 dpi PNGs + a 2-page PDF (needs the dev server on :5199).
# Usage: scripts/print-card.sh [out-dir] [panel-width-mm]   (default 105 mm → folded 105 × 147 mm)
# The card is drawn with 500 CSS px panels, then resampled so one panel is exactly panel-width-mm
# at 300 dpi, with a 3 mm bleed on every edge.
set -euo pipefail
out="${1:-print-out}"
mm="${2:-105}"
mkdir -p "$out"
here="$(cd "$(dirname "$0")" && pwd)"
bleed=$(python3 -c "print(round(3 / $mm * 500))")
read -r w h < <(python3 -c "print(round(($mm*3+6)/25.4*300), round(($mm*1.4+6)/25.4*300))")
s=(--session lc3d-print)
agent-browser "${s[@]}" set viewport $((1500 + 2 * bleed)) $((700 + 2 * bleed)) 3
agent-browser "${s[@]}" open "http://localhost:5199/"
agent-browser "${s[@]}" wait 2500
for side in inside outside dieline; do
  agent-browser "${s[@]}" eval "window.__printSide='$side'; window.__printBleed=$bleed; $(cat "$here/print-layout.js")"
  agent-browser "${s[@]}" wait 800
  agent-browser "${s[@]}" screenshot "$out/thiep-$side.png"
  sips -z "$h" "$w" -s dpiWidth 300 -s dpiHeight 300 "$out/thiep-$side.png" >/dev/null
done
agent-browser "${s[@]}" close
python3 - "$out" <<'PY'
import sys
from PIL import Image
d = sys.argv[1]
pages = [Image.open(f"{d}/thiep-{s}.png").convert("RGB") for s in ("inside", "outside")]
pages[0].save(f"{d}/thiep-2-mat.pdf", save_all=True, append_images=pages[1:], resolution=300)
PY
echo "$out: ${w}x${h} px @300dpi"
