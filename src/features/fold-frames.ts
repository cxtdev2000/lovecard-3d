/**
 * Pre-rendered unfolding for phones: scripts/capture-fold-frames.mjs films the 3D card
 * (render.ts foldStage) at a reference phone size into public/fold-frames/, and this player
 * draws the frame nearest the scroll progress on a canvas, so weak phones get the same motion
 * without compositing the 3D sheet. Frames are decoded off the main thread and only a few stay
 * in memory. The manifest carries a signature of the card's text, photos and colours; when the
 * card was edited on /manage since filming, the frames are stale and the live 3D card is kept.
 */

export type FoldManifest = {
  sig: string;
  /** Panel width, fit-one-panel and fit-whole-sheet scales of the reference phone (fold-card.ts measure). */
  pw: number;
  fitOne: number;
  fitAll: number;
  /** Frame box in CSS px of the reference phone, centred on the panel, and its pixel ratio. */
  w: number;
  h: number;
  dpr: number;
  /** Scroll progress of each frame, ascending; file i is `f<i>.webp`. */
  p: number[];
};

export type FoldFrames = { manifest: FoldManifest; canvas: HTMLCanvasElement; show: (p: number) => void };

const DIR = "/fold-frames/";
const KEEP = 14; // decoded frames held at once (~3.7 MB each)
const AHEAD = 3; // neighbours decoded on each side of the wanted frame

/** FNV-1a of the card's text (guest name left out), photo paths and palette. Same code runs in the capture script. */
export function foldSignature(card: HTMLElement) {
  const walk = document.createTreeWalker(card, NodeFilter.SHOW_TEXT);
  let text = "";
  for (let n = walk.nextNode(); n; n = walk.nextNode()) if (!n.parentElement?.closest("[data-guest]")) text += n.nodeValue;
  const imgs = [...card.querySelectorAll("img")].map((i) => i.getAttribute("src")).join("|");
  const css = getComputedStyle(document.documentElement);
  const colours = ["--paper", "--ink", "--wine", "--gold"].map((v) => css.getPropertyValue(v).trim()).join("|");
  const all = `${text.replace(/\s+/g, " ").trim()}#${imgs}#${colours}`;
  let h = 0x811c9dc5;
  for (let i = 0; i < all.length; i++) h = Math.imul(h ^ all.charCodeAt(i), 0x01000193);
  return (h >>> 0).toString(16);
}

/** Resolves once the first frame is on the canvas, or null when there are no usable frames. */
export async function loadFoldFrames(card: HTMLElement): Promise<FoldFrames | null> {
  if (!("createImageBitmap" in window)) return null;
  let manifest: FoldManifest;
  try {
    const res = await fetch(`${DIR}manifest.json`);
    if (!res.ok) return null;
    manifest = await res.json();
  } catch {
    return null;
  }
  if (!manifest.p?.length || manifest.sig !== foldSignature(card)) return null;

  const count = manifest.p.length;
  const canvas = document.createElement("canvas");
  canvas.className = "fold-frames";
  canvas.width = Math.round(manifest.w * manifest.dpr);
  canvas.height = Math.round(manifest.h * manifest.dpr);
  canvas.setAttribute("aria-hidden", "true");
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;

  const blobs: (Blob | undefined)[] = [];
  const bitmaps = new Map<number, ImageBitmap>();
  const decoding = new Set<number>();
  let want = 0;
  let painted = -1;

  const fetchFrame = async (i: number) => {
    if (blobs[i]) return;
    const res = await fetch(`${DIR}f${i}.webp`);
    if (res.ok) blobs[i] = await res.blob();
  };

  const paint = () => {
    // The wanted frame, else the closest one already decoded.
    let best = -1;
    for (const i of bitmaps.keys()) if (best < 0 || Math.abs(i - want) < Math.abs(best - want)) best = i;
    if (best < 0 || best === painted) return;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(bitmaps.get(best)!, 0, 0, canvas.width, canvas.height);
    painted = best;
  };

  const decode = (i: number) => {
    const blob = blobs[i];
    if (!blob || bitmaps.has(i) || decoding.has(i)) return;
    decoding.add(i);
    createImageBitmap(blob)
      .then((bmp) => {
        bitmaps.set(i, bmp);
        // Drop the frames farthest from where the guest is now.
        while (bitmaps.size > KEEP) {
          let far = -1;
          for (const k of bitmaps.keys()) if (far < 0 || Math.abs(k - want) > Math.abs(far - want)) far = k;
          bitmaps.get(far)!.close();
          bitmaps.delete(far);
          if (far === painted) painted = -1;
        }
        paint();
      })
      .catch(() => {})
      .finally(() => decoding.delete(i));
  };

  const near = () => {
    decode(want);
    for (let d = 1; d <= AHEAD; d++) {
      if (want + d < count) decode(want + d);
      if (want - d >= 0) decode(want - d);
    }
  };

  const show = (p: number) => {
    let lo = 0;
    let hi = count - 1;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (manifest.p[mid] < p) lo = mid + 1;
      else hi = mid;
    }
    want = lo > 0 && p - manifest.p[lo - 1] < manifest.p[lo] - p ? lo - 1 : lo;
    near();
    paint();
  };

  await fetchFrame(0);
  if (!blobs[0]) return null;
  const first = await createImageBitmap(blobs[0]).catch(() => null);
  if (!first) return null;
  bitmaps.set(0, first);
  paint();

  // The rest download in the background: every 8th frame first, so any scroll position soon
  // has a frame close by, then the ones in between.
  const order = [...Array(count).keys()].sort((a, b) => Number(a % 8 !== 0) - Number(b % 8 !== 0) || a - b);
  let next = 1;
  const worker = async () => {
    while (next < order.length) {
      const i = order[next++];
      await fetchFrame(i).catch(() => {});
      if (Math.abs(i - want) <= AHEAD) decode(i);
    }
  };
  void Promise.all([worker(), worker(), worker()]);

  return { manifest, canvas, show };
}
