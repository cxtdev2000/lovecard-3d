import { heart } from "../lib/ornaments";
import { getTier, onTierChange } from "../lib/perf";

/**
 * A few small hearts float off the mouse as it moves, and a little ring of them pops on click.
 * Mouse-only and full-tier only: weak PCs (and anything downgraded at runtime) keep just the CSS
 * heart cursor. A fixed pool of elements is reused round-robin and animated with WAAPI on
 * transform/opacity, so the compositor does the work and nothing is created per move.
 */
export function initCursorTrail() {
  if (getTier() !== "full" || !matchMedia("(hover: hover) and (pointer: fine)").matches) return;
  if (!("animate" in Element.prototype)) return;

  const POOL = 16;
  const layer = document.createElement("div");
  layer.className = "cursor-trail";
  layer.setAttribute("aria-hidden", "true");
  layer.innerHTML = `<span>${heart}</span>`.repeat(POOL);
  document.body.append(layer);
  const dots = [...layer.children] as HTMLElement[];
  const running: (Animation | undefined)[] = [];
  let next = 0;
  let lastX = -99;
  let lastY = -99;
  let lastT = 0;

  const fly = (x: number, y: number, dx: number, dy: number, scale: number, ms: number) => {
    const i = next;
    next = (next + 1) % POOL;
    running[i]?.cancel();
    running[i] = dots[i].animate(
      [
        { transform: `translate3d(${x}px, ${y}px, 0) scale(${scale})`, opacity: 0.9 },
        { transform: `translate3d(${x + dx}px, ${y + dy}px, 0) scale(${scale * 0.35}) rotate(${dx}deg)`, opacity: 0 },
      ],
      { duration: ms, easing: "cubic-bezier(.2,.7,.3,1)" },
    );
  };

  const onMove = (e: PointerEvent) => {
    if (e.pointerType !== "mouse") return;
    const now = e.timeStamp;
    const { clientX: x, clientY: y } = e;
    if (now - lastT < 40 || Math.hypot(x - lastX, y - lastY) < 28) return;
    lastT = now;
    lastX = x;
    lastY = y;
    fly(x + 10, y + 12, (Math.random() - 0.5) * 24, 18 + Math.random() * 14, 0.6 + Math.random() * 0.4, 750);
  };

  const onDown = (e: PointerEvent) => {
    if (e.pointerType !== "mouse" || e.button !== 0) return;
    for (let k = 0; k < 6; k++) {
      const a = (k / 6) * Math.PI * 2 - Math.PI / 2;
      fly(e.clientX, e.clientY, Math.cos(a) * 34, Math.sin(a) * 34 - 8, 0.85, 600);
    }
  };

  addEventListener("pointermove", onMove, { passive: true });
  addEventListener("pointerdown", onDown, { passive: true });

  onTierChange((tier) => {
    if (tier === "full") return;
    removeEventListener("pointermove", onMove);
    removeEventListener("pointerdown", onDown);
    layer.remove();
  });
}
