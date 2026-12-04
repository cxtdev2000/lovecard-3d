import { getTier } from "../lib/perf";

/**
 * Once the envelope is open, a guest who leaves the card alone (no mouse, touch, wheel or key for
 * IDLE_MS) watches it glide slowly down to the end on its own. Any interaction hands control back
 * at once; the glide resumes after another idle spell and rests at the bottom.
 */

const IDLE_MS = 5000;
const SPEED = getTier() === "lite" ? 30 : 38; // px per second: slow enough to read along
const STOP_EVENTS = ["pointerdown", "pointermove", "wheel", "touchstart", "keydown"] as const;

export function initAutoScroll() {
  if (getTier() === "reduced") return;
  let timer = 0;
  let frame = 0;
  let last = 0;
  let y = 0;

  const atBottom = () => window.scrollY + window.innerHeight >= document.documentElement.scrollHeight - 2;
  // Never move the page under an open lightbox, the closed envelope or a field being typed in.
  const busy = () =>
    document.body.classList.contains("locked") ||
    !!document.querySelector("dialog[open]") ||
    document.activeElement?.matches("input, textarea, select") === true;

  const step = (now: number) => {
    if (busy() || atBottom()) return stop();
    // Clamp the frame gap so a background tab coming back doesn't jump the page.
    y += (SPEED * Math.min(now - last, 50)) / 1000;
    last = now;
    window.scrollTo({ top: y, behavior: "instant" });
    frame = requestAnimationFrame(step);
  };

  const start = () => {
    if (busy() || atBottom()) return schedule();
    y = window.scrollY;
    last = performance.now();
    frame = requestAnimationFrame(step);
  };

  function stop() {
    cancelAnimationFrame(frame);
    frame = 0;
  }

  function schedule() {
    clearTimeout(timer);
    timer = window.setTimeout(start, IDLE_MS);
  }

  const onInteract = () => {
    stop();
    schedule();
  };
  for (const ev of STOP_EVENTS) window.addEventListener(ev, onInteract, { passive: true });
  schedule();
}
