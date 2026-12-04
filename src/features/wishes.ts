import type { PublicWish } from "../../api/wishes";
import { $, esc } from "../lib/dom";
import { getTier } from "../lib/perf";
import { sparkleBurst } from "./sparkle-burst";

/**
 * Public guest book under the RSVP form: wishes drift past as hand-written notes on two rows
 * moving in opposite directions, and a guest's own wish flies in as a paper plane when sent.
 */

const API = "/api/wishes";
const MINE_KEY = "wish-mine";
const REFRESH_MS = 45_000;
/** Below this the notes sit still in a centred cluster; a marquee of three looks empty. */
const MARQUEE_MIN = 5;

const ATTEND_LABEL: Record<PublicWish["attend"], string> = {
  yes: "Sẽ đến chung vui",
  maybe: "Đang sắp xếp",
  no: "Gửi lời chúc từ xa",
};

let wishes: PublicWish[] = [];
let expanded = false;
const mine = new Set<string>(JSON.parse(localStorage.getItem(MINE_KEY) ?? "[]"));

function timeAgo(iso: string) {
  const mins = Math.round((Date.now() - new Date(iso).getTime()) / 60_000);
  if (mins < 1) return "vừa xong";
  if (mins < 60) return `${mins} phút trước`;
  const hours = Math.round(mins / 60);
  if (hours < 24) return `${hours} giờ trước`;
  const days = Math.round(hours / 24);
  if (days < 7) return `${days} ngày trước`;
  return new Date(iso).toLocaleDateString("vi-VN", { day: "2-digit", month: "2-digit" });
}

/** Stable pseudo-random number in [0, 1) per wish, so a note keeps its tilt and colour across refreshes. */
function seed(id: string, salt = 0) {
  let h = 2166136261 ^ salt;
  for (const c of id) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  return ((h >>> 0) % 1000) / 1000;
}

function initials(name: string) {
  const parts = name.trim().split(/\s+/);
  return (parts.at(-1)?.[0] ?? "♥").toUpperCase();
}

function note(w: PublicWish, fresh = false) {
  const tilt = (seed(w.id) * 6 - 3).toFixed(1);
  const tone = Math.floor(seed(w.id, 7) * 4);
  const own = mine.has(w.id);
  return `
    <article class="wish-note tone-${tone}${own ? " own" : ""}${fresh ? " fresh" : ""}" style="--tilt:${tilt}deg" data-id="${esc(w.id)}">
      <span class="wish-tape" aria-hidden="true"></span>
      ${own ? '<span class="wish-own">Lời chúc của bạn</span>' : ""}
      <p class="wish-text">${esc(w.wish)}</p>
      <footer class="wish-by">
        <span class="wish-avatar" aria-hidden="true">${esc(initials(w.name))}</span>
        <span class="wish-meta"><b>${esc(w.name)}</b><small>${ATTEND_LABEL[w.attend]} · ${timeAgo(w.at)}</small></span>
      </footer>
    </article>`;
}

function render(freshId?: string) {
  const root = $("#wishes");
  const wall = $("[data-wall]", root);
  $("[data-wish-count]", root).textContent = String(wishes.length);
  const toggle = $<HTMLButtonElement>("[data-wish-toggle]", root);
  const marquee = wishes.length >= MARQUEE_MIN && !expanded && getTier() !== "reduced";
  toggle.hidden = wishes.length < MARQUEE_MIN;
  toggle.textContent = expanded ? "Thu gọn" : "Xem tất cả lời chúc";

  if (!wishes.length) {
    wall.className = "wish-wall is-empty";
    wall.innerHTML = '<p class="wish-empty">Hãy là người đầu tiên để lại lời chúc nhé 💌</p>';
    return;
  }
  if (!marquee) {
    wall.className = `wish-wall ${expanded ? "is-grid" : "is-cluster"}`;
    wall.innerHTML = wishes.map((w) => note(w, w.id === freshId)).join("");
    return;
  }
  // Alternate wishes between two rows; each row is doubled so the -50% loop is seamless.
  const rows = [wishes.filter((_, i) => i % 2 === 0), wishes.filter((_, i) => i % 2 === 1)];
  wall.className = "wish-wall is-marquee";
  wall.innerHTML = rows
    .map((row, r) => {
      const notes = row.map((w) => note(w, w.id === freshId)).join("");
      const dupes = row.map((w) => note(w)).join("");
      return `<div class="wish-row${r ? " reverse" : ""}" style="--dur:${Math.max(row.length * 7, 24)}s">
        <div class="wish-track">${notes}<div class="wish-dupe" aria-hidden="true">${dupes}</div></div>
      </div>`;
    })
    .join("");
}

async function load() {
  try {
    const res = await fetch(API, { headers: { accept: "application/json" } });
    if (!res.ok) return;
    const data = (await res.json()) as { wishes: PublicWish[] };
    // Keep a just-sent wish visible even while the edge cache still serves the older list.
    const known = new Set(data.wishes.map((w) => w.id));
    wishes = [...wishes.filter((w) => mine.has(w.id) && !known.has(w.id)), ...data.wishes];
    render();
  } catch {
    // Offline or blocked: the wall simply keeps what it already shows.
  }
}

/** A paper plane glides in an arc from the send button to the wall. */
function flyPlane(from: Element, to: Element) {
  if (getTier() === "reduced" || !("animate" in Element.prototype)) return Promise.resolve();
  const a = from.getBoundingClientRect();
  const b = to.getBoundingClientRect();
  const plane = document.createElement("span");
  plane.className = "wish-plane";
  plane.innerHTML =
    '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M2 11.5 21.5 3l-6.8 18-3.4-7.2L2 11.5Z"/><path d="m11.3 13.8 10.2-10.8"/></svg>';
  plane.style.left = `${a.left + a.width / 2}px`;
  plane.style.top = `${a.top + a.height / 2}px`;
  document.body.append(plane);
  const dx = b.left + b.width / 2 - (a.left + a.width / 2);
  const dy = b.top + Math.min(b.height / 2, 120) - (a.top + a.height / 2);
  const anim = plane.animate(
    [
      { transform: "translate(-50%,-50%) scale(.6) rotate(-10deg)", opacity: 0 },
      { transform: `translate(calc(-50% + ${dx * 0.35}px), calc(-50% + ${dy * 0.35 - 110}px)) scale(1.15) rotate(-24deg)`, opacity: 1, offset: 0.4 },
      { transform: `translate(calc(-50% + ${dx}px), calc(-50% + ${dy}px)) scale(.7) rotate(12deg)`, opacity: 0.9 },
    ],
    { duration: 1100, easing: "cubic-bezier(.45,.05,.35,1)" },
  );
  return anim.finished.then(() => plane.remove(), () => plane.remove());
}

/** Posts the RSVP. Resolves with the stored wish, or null when the server refused it. */
export async function sendWish(payload: Record<string, string>, button: Element) {
  const res = await fetch(API, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(payload),
  });
  const data = (await res.json().catch(() => ({}))) as { wish?: PublicWish; error?: string };
  if (!res.ok || !data.wish) throw new Error(data.error ?? "Chưa gửi được, bạn thử lại nhé!");
  const wish = data.wish;
  mine.add(wish.id);
  localStorage.setItem(MINE_KEY, JSON.stringify([...mine]));
  if (!wish.wish) return wish;

  const wall = $("[data-wall]");
  await flyPlane(button, wall);
  wishes = [wish, ...wishes.filter((w) => w.id !== wish.id)];
  render(wish.id);
  const fresh = wall.querySelector(".wish-note.fresh");
  if (fresh) {
    fresh.scrollIntoView({ block: "nearest", inline: "center", behavior: "smooth" });
    sparkleBurst(fresh, { size: 0.8 });
  }
  return wish;
}

export function initWishes() {
  const root = $("#wishes");
  $("[data-wish-toggle]", root).addEventListener("click", () => {
    expanded = !expanded;
    render();
    if (!expanded) root.scrollIntoView({ block: "start", behavior: "smooth" });
  });

  load();
  // Refresh only while the guest book is on screen and the tab is visible.
  let visible = false;
  new IntersectionObserver(([e]) => (visible = e.isIntersecting)).observe(root);
  setInterval(() => {
    if (visible && document.visibilityState === "visible") load();
  }, REFRESH_MS);
}
