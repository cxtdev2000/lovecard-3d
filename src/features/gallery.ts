import { wedding } from "../config/wedding";
import { $, $$ } from "../lib/dom";
import { getTier } from "../lib/perf";

/**
 * Coverflow on top of native scroll-snap. Fingers scroll the track natively (compositor-smooth
 * with momentum, even on weak phones); only a mouse is dragged by script. Per frame we write the
 * `--d` offset only for cards that actually moved, so a swipe costs a handful of style writes.
 */
export function initGallery() {
  const track = $("#cf-track");
  const items = $$<HTMLButtonElement>(".cf-item", track);
  const dots = $$<HTMLButtonElement>(".cf-dot");
  const counter = $("#cf-current");
  const last = items.map(() => NaN);
  let centers: number[] = [];
  let width = 1;
  let current = -1;
  let frame = 0;
  let dir = 1;

  const measure = () => {
    width = items[0].offsetWidth || 1;
    centers = items.map((el) => el.offsetLeft + el.offsetWidth / 2);
    last.fill(NaN);
    update();
  };

  const setCurrent = (i: number) => {
    if (i === current) return;
    items[current]?.classList.remove("is-on");
    dots[current]?.removeAttribute("aria-current");
    current = i;
    items[i].classList.add("is-on");
    dots[i]?.setAttribute("aria-current", "true");
    counter.textContent = String(i + 1);
    // Fetch the next couple of photos ahead so a swipe never waits on a download mid-glide.
    for (let j = i - 2; j <= i + 2; j++) {
      const img = items[j]?.querySelector("img");
      if (img?.loading === "lazy") img.loading = "eager";
    }
  };

  const update = () => {
    frame = 0;
    const mid = track.scrollLeft + track.clientWidth / 2;
    let best = 0;
    let bestAbs = Infinity;
    items.forEach((el, i) => {
      const raw = (centers[i] - mid) / width;
      const abs = Math.abs(raw);
      if (abs < bestAbs) [best, bestAbs] = [i, abs];
      const d = Math.round(Math.max(-3, Math.min(3, raw)) * 200) / 200;
      if (d === last[i]) return;
      const z = 10 - Math.round(Math.abs(d) * 2);
      if (Number.isNaN(last[i]) || 10 - Math.round(Math.abs(last[i]) * 2) !== z) el.style.zIndex = String(z);
      last[i] = d;
      el.style.setProperty("--d", String(d));
      el.style.setProperty("--ad", String(Math.abs(d)));
    });
    setCurrent(best);
  };

  const goTo = (i: number, smooth = true) => {
    const idx = Math.max(0, Math.min(items.length - 1, i));
    track.scrollTo({ left: centers[idx] - track.clientWidth / 2, behavior: smooth ? "smooth" : "auto" });
  };

  const autoplay = initAutoplay(track, () => {
    // Ping-pong through the album so it never rewinds across every photo at once.
    if (current >= items.length - 1) dir = -1;
    else if (current <= 0) dir = 1;
    goTo(current + dir);
  });

  track.addEventListener("scroll", () => (frame ||= requestAnimationFrame(update)), { passive: true });
  new ResizeObserver(measure).observe(track);

  const jump = (i: number) => {
    autoplay.hold();
    goTo(i);
  };
  $$("[data-cf]").forEach((btn) => btn.addEventListener("click", () => jump(current + Number(btn.dataset.cf))));
  dots.forEach((dot, i) => dot.addEventListener("click", () => jump(i)));
  track.addEventListener("keydown", (e) => {
    if (e.key === "ArrowRight") jump(current + 1);
    else if (e.key === "ArrowLeft") jump(current - 1);
    else return;
    e.preventDefault();
  });
  track.addEventListener("touchstart", () => autoplay.hold(), { passive: true });

  // Mouse drag only (touch scrolls natively). Snap stays off while dragging and comes back once
  // the glide to the chosen card has ended, so letting go never jumps.
  let drag: { id: number; x: number; left: number; t: number; moved: boolean } | null = null;
  let suppressClick = false;
  let start = 0;
  const resnap = () => track.classList.remove("dragging");
  const endDrag = (e: PointerEvent) => {
    if (!drag || e.pointerId !== drag.id) return;
    const { x, t, moved } = drag;
    drag = null;
    if (!moved) return;
    const dx = e.clientX - x;
    const fast = Math.abs(dx) / Math.max(1, performance.now() - t) > 0.4;
    const steps = Math.round(-dx / width) || (Math.abs(dx) > 40 || fast ? (dx < 0 ? 1 : -1) : 0);
    goTo(start + steps);
    if ("onscrollend" in window) track.addEventListener("scrollend", resnap, { once: true });
    else setTimeout(resnap, 600);
  };
  track.addEventListener("pointerdown", (e) => {
    autoplay.hold();
    if (e.pointerType !== "mouse" || e.button !== 0) return;
    drag = { id: e.pointerId, x: e.clientX, left: track.scrollLeft, t: performance.now(), moved: false };
    start = current;
    suppressClick = false;
  });
  track.addEventListener("pointermove", (e) => {
    if (!drag || e.pointerId !== drag.id) return;
    const dx = e.clientX - drag.x;
    if (!drag.moved) {
      if (Math.abs(dx) < 8) return;
      drag.moved = suppressClick = true;
      track.classList.add("dragging");
      track.setPointerCapture(e.pointerId);
    }
    track.scrollLeft = drag.left - dx;
  });
  track.addEventListener("pointerup", endDrag);
  track.addEventListener("pointercancel", endDrag);
  track.addEventListener("click", (e) => {
    if (suppressClick) {
      e.stopPropagation();
      e.preventDefault();
      suppressClick = false;
    }
  }, true);
  track.addEventListener("dragstart", (e) => e.preventDefault());

  const lightbox = initLightbox((i) => goTo(i, false), autoplay);
  items.forEach((el, i) =>
    el.addEventListener("click", () => (i === current ? lightbox.open(i) : jump(i))),
  );
}

/**
 * Turns the album slowly while it is on screen and nobody is touching it. Any interaction holds
 * it for a while; guests who asked for reduced motion never get it.
 */
function initAutoplay(track: HTMLElement, step: () => void) {
  const EVERY = 4200;
  const HOLD = 9000;
  let visible = false;
  let paused = false;
  let heldUntil = 0;
  let timer = 0;

  const schedule = () => {
    window.clearTimeout(timer);
    if (!visible || paused || document.hidden || getTier() === "reduced") return;
    timer = window.setTimeout(() => {
      if (performance.now() >= heldUntil) step();
      schedule();
    }, Math.max(EVERY, heldUntil - performance.now()));
  };

  new IntersectionObserver(([e]) => {
    visible = e.isIntersecting;
    schedule();
  }, { threshold: 0.6 }).observe(track);
  document.addEventListener("visibilitychange", schedule);

  return {
    hold() {
      heldUntil = performance.now() + HOLD;
      schedule();
    },
    pause(on: boolean) {
      paused = on;
      schedule();
    },
  };
}

function initLightbox(onChange: (i: number) => void, autoplay: { pause(on: boolean): void }) {
  const dlg = $<HTMLDialogElement>("#lightbox");
  const img = $<HTMLImageElement>("#lb-img");
  const photos = wedding.gallery;
  let index = 0;

  const show = (i: number) => {
    index = (i + photos.length) % photos.length;
    img.src = `${photos[index]}.webp`;
    img.alt = `Ảnh cưới ${index + 1}`;
    onChange(index);
  };

  dlg.addEventListener("click", (e) => {
    const btn = (e.target as Element).closest<HTMLElement>("[data-lb]");
    if (btn) {
      if (btn.dataset.lb === "close") dlg.close();
      else show(index + Number(btn.dataset.lb));
    } else if (e.target === dlg) dlg.close();
  });
  dlg.addEventListener("close", () => autoplay.pause(false));
  dlg.addEventListener("keydown", (e) => {
    if (e.key === "ArrowRight") show(index + 1);
    if (e.key === "ArrowLeft") show(index - 1);
  });

  // Swipe left/right to change photo.
  let startX = 0;
  dlg.addEventListener("pointerdown", (e) => (startX = e.clientX));
  dlg.addEventListener("pointerup", (e) => {
    const dx = e.clientX - startX;
    if (Math.abs(dx) > 45) show(index + (dx < 0 ? 1 : -1));
  });

  return {
    open(i: number) {
      show(i);
      autoplay.pause(true);
      dlg.showModal();
    },
  };
}
