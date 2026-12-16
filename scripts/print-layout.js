/*
 * Lays the 3D fold card flat for the printer: run in the dev page (full tier, desktop width),
 * then screenshot the viewport. Usage: scripts/print-card.sh (writes PNGs at 300 dpi).
 * window.__printSide = "inside" | "outside" | "dieline" picks the spread; the die line (arch
 * window cut, panel folds) is drawn on the outside layout, seen from the cover side.
 * Sheet: three 500 × 700 CSS px panels plus a bleed of window.__printBleed px (print-card.sh sizes it to 3 mm).
 */
(async () => {
  const side = window.__printSide || "inside";
  const PW = 500;
  const BLEED = window.__printBleed || 12;
  document.getElementById("print-sheet")?.remove();

  const css = document.createElement("style");
  css.id = "print-style";
  css.textContent = `
    html, body { overflow: hidden !important; }
    #print-sheet { position: fixed; inset: 0; z-index: 2147483647; display: flex; padding: ${BLEED}px;
      background: var(--paper); }
    #print-sheet .fold-card { position: relative; display: flex; width: ${PW * 3}px; height: ${PW * 1.4}px;
      font-size: ${PW / 30}px; transform: none; transform-style: flat; }
    #print-sheet .print-panel { position: relative; width: ${PW}px; height: 100%; }
    #print-sheet .face { transform: none !important; border-radius: 0; box-shadow: none;
      /* Bleed: the face grows past the trim by a transparent border its background paints under,
         so everything positioned inside keeps its place on the trimmed panel. */
      --bl: 0px; --br: 0px; inset: -${BLEED}px calc(-1 * var(--br)) -${BLEED}px calc(-1 * var(--bl));
      border: solid transparent; border-width: ${BLEED}px var(--br) ${BLEED}px var(--bl);
      overflow: clip; overflow-clip-margin: border-box; }
    #print-sheet .print-panel:first-child .face { --bl: ${BLEED}px; }
    #print-sheet .print-panel:last-child .face { --br: ${BLEED}px; }
    #print-sheet .fold-photo img { inset: auto; max-width: none; top: -${BLEED}px; left: calc(-1 * var(--bl));
      width: calc(100% + var(--bl) + var(--br)); height: calc(100% + ${BLEED * 2}px); }
    #print-sheet .fold-photo::before { inset: -${BLEED}px calc(-1 * var(--br)) -${BLEED}px calc(-1 * var(--bl)); }
    #print-sheet .fold-main::before { display: none; }
    #print-sheet .fold-shade { display: none; }
    #print-sheet .fold-cover::after { display: none; }
    #print-sheet .fold-cover .fold-window { box-shadow: 0 0 0 40em var(--paper); }
    /* Printed cards get one handwritten guest line, on the cover; the inside line is dropped. */
    #print-sheet .fold-guest { display: none; }
    #print-sheet .fold-cover-guest b:empty::before { content: none; }
    #print-sheet .fold-back { justify-content: center; gap: 0.6em; }
    #print-sheet .fold-back-hy { font-family: "Songti SC", "Noto Serif CJK SC", "SimSun", serif; font-size: 6em;
      line-height: 1; color: var(--rose-deep); margin-bottom: 0.15em; }
    #print-sheet .fold-back .script { font-size: 2em; color: var(--wine); }
    #print-sheet .fold-back .fold-url { margin-top: 1.4em; font-family: var(--f-serif); font-size: 0.8em;
      letter-spacing: 0.12em; color: var(--gold); }
    #print-sheet.dieline { background: #fff; }
    #print-sheet.dieline .face { visibility: hidden; }
    #print-sheet.dieline .fold-window { visibility: visible; box-shadow: none; border: 1px solid #e00; }
    #print-sheet.dieline .fold-card { outline: 1px solid #000; }
    #print-sheet.dieline .fold-window::before, #print-sheet.dieline .fold-window::after { display: none; }
    #print-sheet.dieline .print-panel + .print-panel { border-left: 1px dashed #00f; }
  `;
  document.getElementById("print-style")?.remove();
  document.head.append(css);

  const face = (sel) => {
    const el = document.querySelector(sel).cloneNode(true);
    el.classList.remove("face-back");
    return el;
  };
  // Back of the middle panel: the outside back cover of the closed card.
  const back = () => {
    const el = document.createElement("div");
    el.className = "face fold-main fold-back";
    const corners = [...document.querySelectorAll(".fold-main > .fold-corner")].map((c) => c.outerHTML).join("");
    const names = document.querySelector(".fold-cover .script").innerHTML;
    const date = document.querySelector(".fold-cover-date").textContent;
    el.innerHTML = `${corners}<span class="fold-back-hy">囍</span><p class="script">${names}</p>
      <p class="fold-cover-date">${date}</p><p class="fold-url">tungvaphuonganh.love</p>`;
    return el;
  };

  // Inside reads A | B | C left to right; turned over, the outside reads C | B | A.
  const faces =
    side === "outside" || side === "dieline"
      ? [face(".fold-photo"), back(), face(".fold-cover")]
      : [face(".fold-booth"), face(".fold-main"), face(".fold-details")];

  const sheet = document.createElement("div");
  sheet.id = "print-sheet";
  if (side === "dieline") sheet.className = "dieline";
  const card = document.createElement("div");
  card.className = "fold-card";
  for (const f of faces) {
    const panel = document.createElement("div");
    panel.className = "print-panel";
    panel.append(f);
    card.append(panel);
  }
  sheet.append(card);
  document.body.append(sheet);

  for (const img of sheet.querySelectorAll("img")) {
    img.removeAttribute("srcset");
    img.removeAttribute("sizes");
    img.loading = "eager";
    img.src = img.src.replace(/-sm(\.\w+)$/, "$1");
    await img.decode().catch(() => {});
  }
  await document.fonts.ready;
  return `${side} ${sheet.getBoundingClientRect().width}x${sheet.getBoundingClientRect().height}`;
})();
