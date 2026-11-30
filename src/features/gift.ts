import { $, $$ } from "../lib/dom";
import { getTier } from "../lib/perf";
import { copyText, toast } from "../lib/toast";

/**
 * Gift box: the lid pops off in 3D, then the bank cards with VietQR codes rise out.
 * It opens by itself once the guest scrolls it into view; a tap still opens it sooner.
 */
export function initGift() {
  const box = $<HTMLButtonElement>("#giftbox");
  const cards = $("#bank-cards");
  const reduced = getTier() === "reduced";
  const open = () => {
    if (box.classList.contains("open")) return;
    box.classList.add("open");
    box.setAttribute("aria-expanded", "true");
    window.setTimeout(() => {
      cards.hidden = false;
      requestAnimationFrame(() => cards.classList.add("in"));
    }, reduced ? 0 : 650);
  };
  box.addEventListener("click", open);

  if ("IntersectionObserver" in window) {
    let timer = 0;
    const io = new IntersectionObserver(
      ([e]) => {
        window.clearTimeout(timer);
        if (!e.isIntersecting) return;
        // Let the box finish rising in (data-reveal) so the guest sees the lid pop.
        timer = window.setTimeout(() => {
          io.disconnect();
          open();
        }, reduced ? 0 : 700);
      },
      { threshold: 0.6 },
    );
    io.observe(box);
  }

  for (const btn of $$("[data-copy]")) {
    btn.addEventListener("click", async () => {
      const ok = await copyText(btn.dataset.copy!);
      toast(ok ? "Đã sao chép số tài khoản" : "Không sao chép được, bạn vui lòng ghi lại nhé");
    });
  }
}
