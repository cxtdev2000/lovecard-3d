import "./styles/invite.css";
import { wedding as w } from "./config/wedding";
import { bootTheme } from "./features/theme";
import { $, dateParts, esc } from "./lib/dom";
import { heart } from "./lib/ornaments";
import { applySettings } from "./lib/settings";
import { copyText, toast } from "./lib/toast";

/**
 * /invite: the couple types guest names (one per line) and gets a named link for each,
 * `/m/<name>`, which opens the card with that name on the envelope and in the share preview.
 * The list lives on the server (/api/invites), so links made on any phone show up on every other one.
 */

type Invite = { name: string; at: number };

const STORE = "invite-links";
const PREFIXES = ["Anh", "Chị", "Em", "Bạn", "Cô", "Chú", "Bác", "Gia đình"];

let invites: Invite[] = [];

/** Every call answers with the whole list, so the page always shows what the server holds. */
async function api(method: "GET" | "POST" | "DELETE", body?: unknown) {
  const res = await fetch("/api/invites", {
    method,
    headers: body ? { "content-type": "application/json" } : undefined,
    body: body ? JSON.stringify(body) : undefined,
  });
  const data = (await res.json().catch(() => ({}))) as { invites?: Invite[]; error?: string };
  if (!res.ok || !data.invites) throw new Error(data.error || "Không kết nối được, bạn thử lại nhé");
  invites = data.invites;
}
const failed = (err: unknown) => toast(err instanceof Error ? err.message : "Có lỗi, bạn thử lại nhé");

/** Links made before the list moved to the server sit in this browser only: upload them once. */
async function load() {
  const old: Invite[] = JSON.parse(localStorage.getItem(STORE) ?? "[]");
  if (old.length) {
    await api("POST", { invites: old });
    localStorage.removeItem(STORE);
  } else await api("GET");
}

/** "/" would split the path, and the card shows at most 60 characters. */
const tidy = (name: string) => name.replace(/[/\\]/g, " ").replace(/\s+/g, " ").trim().slice(0, 60);
const linkFor = (name: string) => `${location.origin}/m/${encodeURIComponent(name)}`;
const message = (name: string) =>
  `Trân trọng kính mời ${name} đến dự lễ thành hôn của ${w.groom.name} & ${w.bride.name} ` +
  `vào ${dateLine()} 💍\nThiệp mời riêng gửi ${name}: ${linkFor(name)}`;
function dateLine() {
  const day = dateParts(w.date);
  return `${day.weekday}, ngày ${day.day}/${day.month}/${day.year}`;
}
const initial = (name: string) => (name.split(" ").at(-1)?.[0] ?? "♥").toUpperCase();

function page() {
  return `
  <main class="inv">
    <header class="inv-head">
      <a class="inv-back" href="/">← Về thiệp cưới</a>
      <p class="script">Thiệp mời đích danh</p>
      <h1>Gửi riêng từng người thương</h1>
      <p class="inv-sub">Nhập tên khách mời, mỗi người nhận một đường link riêng — mở ra là phong bì có tên của họ.</p>
    </header>

    <div class="inv-grid">
      <form class="inv-form" id="inv-form" novalidate>
        <label class="inv-label" for="inv-names">Tên khách mời <small>mỗi dòng một người</small></label>
        <div class="inv-chips" role="group" aria-label="Thêm cách xưng hô">
          ${PREFIXES.map((p) => `<button type="button" class="inv-chip" data-prefix="${p}">${p}</button>`).join("")}
        </div>
        <textarea id="inv-names" rows="5" placeholder="Anh Minh&#10;Chị Lan &amp; gia đình&#10;Bạn Hoa"></textarea>
        <p class="inv-error" role="alert" hidden></p>
        <button class="btn btn-primary" type="submit">${heart}Tạo link mời</button>
      </form>

      <figure class="inv-preview" aria-label="Xem trước phong bì">
        <div class="inv-env">
          <span class="inv-env-flap" aria-hidden="true"></span>
          <p>Trân trọng kính mời</p>
          <strong data-preview>Quý khách</strong>
          <span class="inv-env-seal" aria-hidden="true">${esc(w.initials)}</span>
        </div>
        <figcaption>Tên khách hiện trên phong bì và dòng "Trân trọng kính mời" trong thiệp</figcaption>
      </figure>
    </div>

    <section class="inv-list">
      <div class="inv-list-head">
        <h2>Link đã tạo <b data-count>0</b></h2>
        <button class="btn btn-ghost" type="button" data-clear hidden>Xoá hết</button>
      </div>
      <ul data-list></ul>
    </section>
  </main>
  <div class="toast" id="toast" role="status" aria-live="polite"></div>`;
}

function item({ name }: Invite, fresh: boolean) {
  const link = linkFor(name);
  const shown = `${location.host}/m/${name}`;
  return `
    <li class="inv-item${fresh ? " fresh" : ""}" data-name="${esc(name)}">
      <span class="inv-avatar" aria-hidden="true">${esc(initial(name))}</span>
      <div class="inv-info">
        <b>${esc(name)}</b>
        <a href="${esc(link)}" target="_blank" rel="noopener">${esc(shown)}</a>
      </div>
      <div class="inv-actions">
        <button class="btn btn-primary" type="button" data-act="copy">Sao chép link</button>
        <button class="btn btn-soft" type="button" data-act="msg">Sao chép lời mời</button>
        ${"share" in navigator ? '<button class="btn btn-ghost" type="button" data-act="share">Chia sẻ</button>' : ""}
        <button class="inv-del" type="button" data-act="del" aria-label="Xoá ${esc(name)}">×</button>
      </div>
    </li>`;
}

function renderList(fresh: string[] = []) {
  $("[data-list]").innerHTML = invites.length
    ? invites.map((i) => item(i, fresh.includes(i.name))).join("")
    : '<li class="inv-empty">Chưa có link nào — nhập tên ở trên để bắt đầu nhé 💌</li>';
  $("[data-count]").textContent = String(invites.length);
  $("[data-clear]").hidden = !invites.length;
}

async function init() {
  await applySettings();
  bootTheme();
  $("#app").innerHTML = page();
  const form = $<HTMLFormElement>("#inv-form");
  const input = $<HTMLTextAreaElement>("#inv-names");
  const preview = $("[data-preview]");
  const error = $(".inv-error");

  // The preview follows the line being typed.
  const syncPreview = () => {
    const before = input.value.slice(0, input.selectionStart);
    const line = input.value.split("\n")[before.split("\n").length - 1] ?? "";
    preview.textContent = tidy(line) || "Quý khách";
  };
  input.addEventListener("input", syncPreview);
  input.addEventListener("click", syncPreview);
  input.addEventListener("keyup", syncPreview);

  // A chip swaps the title at the start of the current line ("Anh Minh" → "Chị Minh").
  form.addEventListener("click", (ev) => {
    const chip = (ev.target as Element).closest<HTMLButtonElement>("[data-prefix]");
    if (!chip) return;
    const pos = input.selectionStart;
    const start = input.value.lastIndexOf("\n", pos - 1) + 1;
    const endAt = input.value.indexOf("\n", pos);
    const end = endAt < 0 ? input.value.length : endAt;
    const bare = input.value.slice(start, end).replace(new RegExp(`^(${PREFIXES.join("|")})\\s+`, "i"), "");
    const line = `${chip.dataset.prefix} ${bare}`;
    input.setRangeText(line, start, end, "end");
    input.focus();
    syncPreview();
  });

  form.addEventListener("submit", async (ev) => {
    ev.preventDefault();
    const names = [...new Set(input.value.split("\n").map(tidy).filter(Boolean))];
    if (!names.length) {
      error.textContent = "Bạn nhập ít nhất một tên khách mời nhé!";
      error.hidden = false;
      input.focus();
      return;
    }
    error.hidden = true;
    const submit = form.querySelector<HTMLButtonElement>("[type=submit]")!;
    submit.disabled = true;
    try {
      await api("POST", { invites: names.map((name) => ({ name })) });
    } catch (err) {
      return failed(err);
    } finally {
      submit.disabled = false;
    }
    renderList(names);
    input.value = "";
    syncPreview();
    toast(names.length > 1 ? `Đã tạo ${names.length} link mời 💌` : `Đã tạo link cho ${names[0]} 💌`);
    $(".inv-list").scrollIntoView({ behavior: "smooth", block: "start" });
  });

  $("[data-list]").addEventListener("click", async (ev) => {
    const btn = (ev.target as Element).closest<HTMLButtonElement>("[data-act]");
    const name = btn?.closest<HTMLElement>("[data-name]")?.dataset.name;
    if (!btn || !name) return;
    const act = btn.dataset.act;
    if (act === "copy") toast((await copyText(linkFor(name))) ? `Đã sao chép link của ${name}` : "Không sao chép được, bạn giữ vào link để copy nhé");
    if (act === "msg") toast((await copyText(message(name))) ? "Đã sao chép lời mời — dán vào Zalo/Messenger nhé!" : "Không sao chép được");
    if (act === "share") navigator.share({ title: `Thiệp mời gửi ${name}`, text: message(name).split("\n")[0], url: linkFor(name) }).catch(() => {});
    if (act === "del") {
      btn.disabled = true;
      await api("DELETE", { name }).then(() => renderList(), failed);
      btn.disabled = false;
    }
  });

  $("[data-clear]").addEventListener("click", async () => {
    if (!confirm("Xoá toàn bộ danh sách link đã tạo? Mọi máy sẽ không thấy danh sách nữa (link đã gửi vẫn mở được).")) return;
    await api("DELETE", { all: true }).then(() => renderList(), failed);
  });

  renderList();
  await load().then(() => renderList(), failed);
}

init();
