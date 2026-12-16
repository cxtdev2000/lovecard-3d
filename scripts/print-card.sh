#!/usr/bin/env bash
# Exports the fold card as print-ready 300 dpi PNGs + a 2-page PDF (needs the dev server on :5199).
# Usage: scripts/print-card.sh [out-dir] [panel-width-mm] [bleed-mm]
#   defaults 127 mm (folded 127 × 177.8 mm, flat 381 × 177.8 mm) and 0 mm bleed.
# The card is drawn with 500 CSS px panels, then resampled so one panel is exactly panel-width-mm
# at 300 dpi, plus bleed-mm on every edge.
set -euo pipefail
out="${1:-print-out}"
mm="${2:-127}"
bl="${3:-0}"
mkdir -p "$out"
here="$(cd "$(dirname "$0")" && pwd)"
bleed=$(python3 -c "print(round($bl / $mm * 500))")
read -r w h < <(python3 -c "print(round(($mm*3+2*$bl)/25.4*300), round(($mm*1.4+2*$bl)/25.4*300))")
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
