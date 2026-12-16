import { $, $$ } from "../lib/dom";
import { guestName } from "../lib/guest";
import { getTier } from "../lib/perf";
import { sparkleBurst } from "./sparkle-burst";

/**
 * Fills the guest name of a named link (made on /invite) on the envelope, the hero greeting
 * (`[data-guest-line]`, shown only for named links, swapped in for `[data-guest-hide]`) and the guest lines on the 3D card's
 * cover and invitation panel (`[data-guest]`).
 */
function personalise() {
  const to = guestName();
  if (!to) return;
  for (const el of [$("#guest-name"), ...$$("[data-guest]")]) el.textContent = to;
  for (const el of $$<HTMLElement>("[data-guest-line]")) el.hidden = false;
  for (const el of $$<HTMLElement>("[data-guest-hide]")) el.hidden = true;
  $(".env-to")?.classList.toggle("long", to.length > 18);
  for (const el of $$(".fold-cover-guest")) el.classList.toggle("long", to.length > 22);
}

/** Opening sequence: flap swings open in 3D → letter rises → the whole intro dissolves into the card. */
export function initEnvelope(onOpen: () => void) {
  personalise();
  const intro = $("#intro");
  const envelope = $<HTMLButtonElement>("#envelope");
  const card = $("#card");
  document.body.classList.add("locked");
  // A reload would otherwise restore the old scroll position behind the envelope.
  history.scrollRestoration = "manual";
  scrollTo(0, 0);

  const fast = getTier() === "reduced";
  let opened = false;

  envelope.addEventListener("click", () => {
    if (opened) return;
    opened = true;
    card.classList.add("ready");
    onOpen();
    sparkleBurst($(".env-seal", envelope));
    intro.classList.add("opening");
    window.setTimeout(
      () => {
        intro.classList.add("opened");
        card.inert = false;
        document.body.classList.remove("locked");
        card.classList.add("shown");
      },
      fast ? 0 : 1500,
    );
    window.setTimeout(() => intro.remove(), fast ? 400 : 2400);
  });
}
