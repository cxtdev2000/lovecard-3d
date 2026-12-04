import { wedding } from "../config/wedding";
import { $ } from "../lib/dom";
import { guestName } from "../lib/guest";
import { copyText, toast } from "../lib/toast";
import { sendWish } from "./wishes";

type Attend = "yes" | "maybe" | "no";

/**
 * The RSVP is stored by `/api/wishes` (the couple reads full replies in Vercel Blob) and its wish
 * joins the public guest book; "Gửi qua Zalo" still pastes the same text to the host's phone.
 */
export function initRsvp() {
  const form = $<HTMLFormElement>("#rsvp-form");
  const error = $(".form-error", form);
  const phone = wedding.groom.phone ?? "";
  // A named invitation already knows who is answering.
  form.querySelector<HTMLInputElement>("[name=name]")!.value = guestName();

  // The head count only matters for guests who may come.
  const guestsField = $("[data-guests]", form);
  form.addEventListener("change", (ev) => {
    const t = ev.target as HTMLInputElement;
    if (t.name === "attend") guestsField.hidden = t.value === "no";
  });

  const compose = (): string | null => {
    const data = new FormData(form);
    const name = String(data.get("name") ?? "").trim();
    if (!name) {
      error.textContent = "Bạn cho chúng mình biết tên nhé!";
      error.hidden = false;
      form.querySelector<HTMLInputElement>("[name=name]")!.focus();
      return null;
    }
    error.hidden = true;
    const guests = form.querySelector<HTMLSelectElement>("[name=guests]")!.selectedOptions[0].text;
    const wish = String(data.get("wish") ?? "").trim();
    const answer = {
      yes: `Tham dự: Có (${guests})`,
      maybe: `Tham dự: Đang cân nhắc (${guests})`,
      no: "Tham dự: Rất tiếc, không đến được",
    }[String(data.get("attend")) as Attend];
    return [
      `Xác nhận dự cưới ${wedding.groom.name} & ${wedding.bride.name}`,
      `Tên: ${name}`,
      answer,
      wish && `Lời chúc: ${wish}`,
    ]
      .filter(Boolean)
      .join("\n");
  };

  const send = $<HTMLButtonElement>("[data-send]", form);
  form.addEventListener("submit", async (ev) => {
    ev.preventDefault();
    if (!compose() || send.disabled) return;
    const payload = Object.fromEntries(Array.from(new FormData(form), ([k, v]) => [k, String(v)]));
    send.disabled = true;
    send.textContent = "Đang gửi…";
    try {
      const wish = await sendWish(payload, send);
      form.querySelector<HTMLTextAreaElement>("[name=wish]")!.value = "";
      toast(wish.wish ? "Lời chúc của bạn đã bay vào sổ lưu bút 💌" : "Cảm ơn bạn đã phản hồi!");
    } catch (e) {
      // A TypeError is a network failure whose browser message means nothing to guests.
      error.textContent = e instanceof Error && !(e instanceof TypeError) ? e.message : "Chưa gửi được, bạn thử lại nhé!";
      error.hidden = false;
    } finally {
      send.disabled = false;
      send.textContent = "Gửi lời chúc";
    }
  });

  $("[data-zalo]", form).addEventListener("click", async () => {
    const msg = compose();
    if (!msg) return;
    const ok = await copyText(msg);
    toast(ok ? "Đã sao chép lời nhắn — dán vào Zalo nhé!" : "Mở Zalo để gửi lời nhắn nhé!");
    window.open(`https://zalo.me/${phone}`, "_blank", "noopener");
  });
}
