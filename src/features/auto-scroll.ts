import { getTier } from "../lib/perf";

/**
 * Once the envelope is open, a guest who leaves the card alone (no mouse, touch, wheel, key or
 * scroll of their own for IDLE_MS) watches it glide slowly down to the end on its own. Any
 * interaction hands control back at once; the glide resumes after another idle spell and rests at
 * the bottom.
 */

const IDLE_MS = 5000;
const SPEED = getTier() === "lite" ? 30 : 38; // px per second: slow enough to read along
/** How far the page may sit from where the glide put it before it counts as the guest's scroll. */
const DRIFT_PX = 3;
// Phones stop sending pointermove once the browser takes over a swipe, so touchmove and scroll
// (momentum after the finger lifts) must count as interaction too.
const STOP_EVENTS = ["pointerdown", "pointermove", "wheel", "touchstart", "touchmove", "touchend", "keydown"] as const;

export function initAutoScroll() {
  if (getTier() === "reduced") return;
  let timer = 0;
  let frame = 0;
  let last = 0;
  let y = 0;
  let touching = false;

  const atBottom = () => window.scrollY + window.innerHeight >= document.documentElement.scrollHeight - 2;
  // Never move the page under a finger, an open lightbox, the closed envelope or a field being typed in.
  const busy = () =>
    touching ||
    document.body.classList.contains("locked") ||
    !!document.querySelector("dialog[open]") ||
    document.activeElement?.matches("input, textarea, select") === true;

  const step = (now: number) => {
    if (busy() || atBottom()) return stop();
    // The page moved away from the glide without us: the guest (or the browser for them) scrolled.
    if (Math.abs(window.scrollY - y) > DRIFT_PX) return onInteract();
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

  function onInteract() {
    stop();
    schedule();
  }

  for (const ev of STOP_EVENTS) window.addEventListener(ev, onInteract, { passive: true });
  window.addEventListener("touchstart", () => (touching = true), { passive: true });
  for (const ev of ["touchend", "touchcancel"]) window.addEventListener(ev, () => (touching = false), { passive: true });
  // While idle, any scroll (momentum, anchor jumps) restarts the wait; while gliding, only a scroll
  // that strays from the glide's own position does.
  window.addEventListener(
    "scroll",
    () => {
      if (!frame || Math.abs(window.scrollY - y) > DRIFT_PX) onInteract();
    },
    { passive: true },
  );
  schedule();
}
