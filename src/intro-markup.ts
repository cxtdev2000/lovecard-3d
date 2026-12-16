import { wedding as w } from "./config/wedding";
import { dateParts, esc } from "./lib/dom";
import { medallion, sprig } from "./lib/ornaments";

/**
 * The envelope screen. Kept free of DOM access so the build can also bake it into index.html
 * (vite.config.ts): guests see the envelope as soon as the HTML arrives instead of after the
 * script and /api/settings. render() keeps that baked copy when it still matches the config.
 */

export const ornament = (cls: string) => `<span class="orn ${cls}" data-draw aria-hidden="true">${sprig}</span>`;

export function introMarkup() {
  const main = dateParts(w.date);
  return `<div class="intro" id="intro">
    <span class="medallion" data-draw aria-hidden="true">${medallion}</span>
    ${ornament("orn-tl")}${ornament("orn-br")}
    <div class="intro-inner">
      <button class="envelope" id="envelope" type="button">
        <span class="env-back"></span>
        <span class="env-letter">
          <span class="letter-inner">
            <span class="script">Save the date</span>
            <span class="letter-names">${esc(w.groom.name)} <em>&amp;</em> ${esc(w.bride.name)}</span>
            <span class="letter-date">${main.day} · ${main.month} · ${main.year}</span>
          </span>
        </span>
        <span class="env-pocket"></span>
        <span class="env-flap"></span>
        <span class="env-seal">${esc(w.initials)}</span>
        <span class="env-to">Kính gửi<strong id="guest-name">Quý khách</strong></span>
        <span class="sr-only">Mở thiệp cưới</span>
      </button>
      <p class="intro-hint">Chạm để mở thiệp</p>
    </div>
  </div>`;
}

/** Short fingerprint of the intro markup, so render() can tell whether the baked copy is current. */
export function introSig(html: string) {
  let h = 5381;
  for (let i = 0; i < html.length; i++) h = (h * 33) ^ html.charCodeAt(i);
  return (h >>> 0).toString(36);
}
