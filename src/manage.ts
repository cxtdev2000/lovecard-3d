import "./styles/manage.css";
import type { Reply } from "../api/wishes";
import { themes } from "./config/themes";
import { wedding } from "./config/wedding";
import { bootTheme } from "./features/theme";
import { $, $$, esc } from "./lib/dom";
import { mergeInto } from "./lib/settings";
import { toast } from "./lib/toast";

/**
 * /manage: the couple's admin. Lists every RSVP (head count included) so spam wishes can be hidden
 * or deleted, and edits the card's settings through a form generated from `config/wedding.ts`.
 */

type Row = Reply & { path: string };
type Obj = Record<string, unknown>;

const API = "/api/manage";
const ATTEND: Record<Reply["attend"], string> = { yes: "Sẽ đến", maybe: "Đang sắp xếp", no: "Không đến" };
/** ISO time in the wedding's zone, as the config writes it. */
const VN_ISO = /^\d{4}-\d\d-\d\dT\d\d:\d\d(:\d\d)?\+07:00$/;

const LABELS: Record<string, string> = {
  title: "Tiêu đề trang",
  description: "Mô tả ngắn",
  initials: "Chữ viết tắt (con dấu)",
  date: "Ngày giờ chính (đếm ngược)",
  lunarDate: "Ngày âm lịch",
  heroPhoto: "Ảnh bìa",
  quote: "Câu trích dẫn",
  theme: "Chủ đề màu mặc định",
  themePicker: "Cho khách tự đổi màu",
  music: "Link nhạc nền",
  groom: "Chú rể",
  bride: "Cô dâu",
  name: "Tên gọi",
  fullName: "Họ tên đầy đủ",
  role: "Vai trò",
  parents: "Bố mẹ (mỗi dòng một người)",
  home: "Quê quán",
  bio: "Giới thiệu",
  photo: "Ảnh",
  phone: "Số điện thoại",
  bank: "Tài khoản mừng cưới",
  "bank.name": "Ngân hàng",
  number: "Số tài khoản",
  owner: "Chủ tài khoản",
  events: "Sự kiện",
  start: "Bắt đầu",
  durationMin: "Thời lượng (phút)",
  place: "Địa điểm",
  address: "Địa chỉ",
  mapUrl: "Link Google Maps",
  letter: "Thư mời",
  paragraphs: "Các đoạn thư (mỗi dòng một đoạn)",
  story: "Chuyện tình",
  text: "Nội dung",
  gallery: "Album ảnh (mỗi dòng một ảnh)",
};

let rows: Row[] = [];
let settings: Obj = {};
const selected = new Set<string>();

async function api<T = Obj>(method: "GET" | "POST", body?: Obj): Promise<T> {
  const res = await fetch(API, {
    method,
    credentials: "same-origin",
    headers: body ? { "content-type": "application/json" } : {},
    body: body ? JSON.stringify(body) : undefined,
  });
  const data = await res.json().catch(() => ({}));
  if (res.status === 401 && body?.action !== "login") {
    showLogin();
    throw new Error("Phiên đăng nhập đã hết");
  }
  if (!res.ok) throw new Error((data as { error?: string }).error ?? `Lỗi ${res.status}`);
  return data as T;
}

const fmtTime = (iso: string) =>
  new Date(iso).toLocaleString("vi-VN", { timeZone: "Asia/Ho_Chi_Minh", day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" });

/* ---------- Login ---------- */

function showLogin() {
  $("#app").innerHTML = `
    <main class="mg-login">
      <form class="mg-card" id="login">
        <p class="script">Xuân Tùng & Phương Anh</p>
        <h1>Quản lý thiệp cưới</h1>
        <label>Tài khoản<input name="user" autocomplete="username" value="admin" required></label>
        <label>Mật khẩu<input name="pass" type="password" autocomplete="current-password" required autofocus></label>
        <p class="mg-error" role="alert" hidden></p>
        <button class="btn btn-primary" type="submit">Đăng nhập</button>
      </form>
    </main>
    <div class="toast" id="toast" role="status" aria-live="polite"></div>`;
  const form = $<HTMLFormElement>("#login");
  form.addEventListener("submit", async (ev) => {
    ev.preventDefault();
    const btn = $<HTMLButtonElement>("button", form);
    const error = $(".mg-error", form);
    const data = new FormData(form);
    btn.disabled = true;
    try {
      await api("POST", { action: "login", user: data.get("user"), pass: data.get("pass") });
      await openDashboard();
    } catch (e) {
      error.textContent = (e as Error).message;
      error.hidden = false;
      btn.disabled = false;
    }
  });
}

/* ---------- Dashboard ---------- */

async function openDashboard() {
  const data = await api<{ settings: Obj; replies: Row[] }>("GET");
  rows = data.replies;
  settings = data.settings;
  $("#app").innerHTML = `
    <main class="mg">
      <header class="mg-head">
        <div>
          <p class="script">Xuân Tùng & Phương Anh</p>
          <h1>Quản lý thiệp cưới</h1>
        </div>
        <nav>
          <a class="btn btn-ghost" href="/" target="_blank" rel="noopener">Xem thiệp</a>
          <a class="btn btn-ghost" href="/invite" target="_blank" rel="noopener">Tạo link mời</a>
          <button class="btn btn-soft" type="button" data-logout>Đăng xuất</button>
        </nav>
      </header>
      <div class="mg-tabs" role="tablist">
        <button role="tab" aria-selected="true" data-tab="replies">Lời chúc & RSVP</button>
        <button role="tab" aria-selected="false" data-tab="settings">Thông số thiệp</button>
      </div>
      <section data-panel="replies"></section>
      <section data-panel="settings" hidden></section>
    </main>
    <div class="toast" id="toast" role="status" aria-live="polite"></div>`;

  $$<HTMLButtonElement>("[data-tab]").forEach((tab) =>
    tab.addEventListener("click", () => {
      $$("[data-tab]").forEach((t) => t.setAttribute("aria-selected", String(t === tab)));
      $$<HTMLElement>("[data-panel]").forEach((p) => (p.hidden = p.dataset.panel !== tab.dataset.tab));
    }),
  );
  $("[data-logout]").addEventListener("click", async () => {
    await api("POST", { action: "logout" }).catch(() => {});
    showLogin();
  });
  renderReplies();
  renderSettings();
}

async function reload() {
  const data = await api<{ settings: Obj; replies: Row[] }>("GET");
  rows = data.replies;
  for (const p of [...selected]) if (!rows.some((r) => r.path === p)) selected.delete(p);
  renderRows();
  renderStats();
}

/* ---------- Replies ---------- */

function renderReplies() {
  $('[data-panel="replies"]').innerHTML = `
    <div class="mg-stats" data-stats></div>
    <div class="mg-tools">
      <input type="search" placeholder="Tìm theo tên hoặc lời chúc…" data-search>
      <select data-filter>
        <option value="">Tất cả</option>
        <option value="wish">Có lời chúc</option>
        <option value="yes">Sẽ đến</option>
        <option value="maybe">Đang sắp xếp</option>
        <option value="no">Không đến</option>
      </select>
      <span class="mg-spacer"></span>
      <button class="btn btn-ghost" type="button" data-csv>Tải CSV</button>
      <button class="btn btn-ghost" type="button" data-reload>Làm mới</button>
    </div>
    <div class="mg-bulk" data-bulk hidden>
      <span data-bulk-count></span>
      <button class="btn btn-soft" type="button" data-bulk-act="clearWish">Ẩn lời chúc</button>
      <button class="btn btn-danger" type="button" data-bulk-act="deleteReplies">Xoá hẳn</button>
    </div>
    <div class="mg-table-wrap">
      <table class="mg-table">
        <thead><tr>
          <th><input type="checkbox" data-all aria-label="Chọn tất cả"></th>
          <th>Khách</th><th>Tham dự</th><th>Lời chúc</th><th>Thời gian</th><th></th>
        </tr></thead>
        <tbody data-rows></tbody>
      </table>
    </div>
    <p class="mg-hint">Ẩn lời chúc: giữ lại xác nhận tham dự, chỉ bỏ nội dung khỏi sổ lưu bút. Thiệp cập nhật sau khoảng 1 phút.</p>`;

  const panel = $('[data-panel="replies"]');
  $("[data-search]", panel).addEventListener("input", renderRows);
  $("[data-filter]", panel).addEventListener("change", renderRows);
  $("[data-reload]", panel).addEventListener("click", () => reload().then(() => toast("Đã làm mới")).catch((e) => toast(e.message)));
  $("[data-csv]", panel).addEventListener("click", downloadCsv);
  $<HTMLInputElement>("[data-all]", panel).addEventListener("change", (ev) => {
    const on = (ev.target as HTMLInputElement).checked;
    for (const r of visibleRows()) on ? selected.add(r.path) : selected.delete(r.path);
    renderRows();
  });
  $("[data-rows]", panel).addEventListener("change", (ev) => {
    const box = ev.target as HTMLInputElement;
    if (!box.dataset.pick) return;
    box.checked ? selected.add(box.dataset.pick) : selected.delete(box.dataset.pick);
    syncBulk();
  });
  $("[data-rows]", panel).addEventListener("click", (ev) => {
    const btn = (ev.target as Element).closest<HTMLButtonElement>("[data-act]");
    if (btn) act(btn.dataset.act!, [btn.closest<HTMLElement>("[data-path]")!.dataset.path!]);
  });
  $("[data-bulk]", panel).addEventListener("click", (ev) => {
    const btn = (ev.target as Element).closest<HTMLButtonElement>("[data-bulk-act]");
    if (btn) act(btn.dataset.bulkAct!, [...selected]);
  });
  renderStats();
  renderRows();
}

function renderStats() {
  const count = (a: Reply["attend"]) => rows.filter((r) => r.attend === a).length;
  const guests = rows.filter((r) => r.attend === "yes").reduce((n, r) => n + (r.guests || 1), 0);
  const tiles = [
    ["Phản hồi", rows.length],
    ["Sẽ đến", count("yes")],
    ["Tổng số khách", guests],
    ["Đang sắp xếp", count("maybe")],
    ["Không đến", count("no")],
    ["Lời chúc", rows.filter((r) => r.wish).length],
  ];
  $("[data-stats]").innerHTML = tiles.map(([label, n]) => `<div class="mg-stat"><b>${n}</b><span>${label}</span></div>`).join("");
}

function visibleRows() {
  const q = $<HTMLInputElement>("[data-search]").value.trim().toLowerCase();
  const filter = $<HTMLSelectElement>("[data-filter]").value;
  return rows.filter(
    (r) =>
      (!q || r.name.toLowerCase().includes(q) || r.wish.toLowerCase().includes(q)) &&
      (!filter || (filter === "wish" ? !!r.wish : r.attend === filter)),
  );
}

function renderRows() {
  const list = visibleRows();
  $("[data-rows]").innerHTML = list.length
    ? list
        .map(
          (r) => `
      <tr data-path="${esc(r.path)}">
        <td><input type="checkbox" data-pick="${esc(r.path)}" ${selected.has(r.path) ? "checked" : ""} aria-label="Chọn ${esc(r.name)}"></td>
        <td class="mg-name">${esc(r.name)}</td>
        <td><span class="mg-badge ${r.attend}">${ATTEND[r.attend]}</span>${r.attend === "yes" ? ` <small>${r.guests || 1} người</small>` : ""}</td>
        <td class="mg-wish">${r.wish ? esc(r.wish) : '<em class="mg-muted">(không có lời chúc)</em>'}</td>
        <td class="mg-time">${fmtTime(r.at)}</td>
        <td class="mg-row-actions">
          ${r.wish ? '<button type="button" class="mg-link" data-act="clearWish">Ẩn</button>' : ""}
          <button type="button" class="mg-link danger" data-act="deleteReplies">Xoá</button>
        </td>
      </tr>`,
        )
        .join("")
    : `<tr><td colspan="6" class="mg-empty">${rows.length ? "Không có kết quả phù hợp" : "Chưa có phản hồi nào"}</td></tr>`;
  const all = $<HTMLInputElement>("[data-all]");
  all.checked = list.length > 0 && list.every((r) => selected.has(r.path));
  syncBulk();
}

function syncBulk() {
  $("[data-bulk]").hidden = !selected.size;
  $("[data-bulk-count]").textContent = `Đã chọn ${selected.size}`;
}

async function act(action: string, paths: string[]) {
  if (!paths.length) return;
  const many = paths.length > 1 ? `${paths.length} phản hồi` : `phản hồi của ${rows.find((r) => r.path === paths[0])?.name ?? "khách"}`;
  const question =
    action === "deleteReplies" ? `Xoá hẳn ${many}? Không khôi phục được.` : `Ẩn lời chúc của ${many}? Xác nhận tham dự vẫn được giữ.`;
  if (!confirm(question)) return;
  try {
    await api("POST", { action, paths });
    paths.forEach((p) => selected.delete(p));
    await reload();
    toast(action === "deleteReplies" ? "Đã xoá" : "Đã ẩn lời chúc");
  } catch (e) {
    toast((e as Error).message);
  }
}

function downloadCsv() {
  const cell = (v: unknown) => `"${String(v ?? "").replace(/"/g, '""')}"`;
  const lines = [
    ["Tên", "Tham dự", "Số khách", "Lời chúc", "Thời gian"].map(cell).join(","),
    ...rows.map((r) => [r.name, ATTEND[r.attend], r.attend === "yes" ? r.guests || 1 : 0, r.wish, fmtTime(r.at)].map(cell).join(",")),
  ];
  // BOM so Excel reads the Vietnamese text as UTF-8.
  const url = URL.createObjectURL(new Blob(["\uFEFF" + lines.join("\n")], { type: "text/csv;charset=utf-8" }));
  const a = Object.assign(document.createElement("a"), { href: url, download: "rsvp-loi-chuc.csv" });
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/* ---------- Settings form (generated from the config shape) ---------- */

const labelFor = (path: (string | number)[]) => {
  const key = String(path.at(-1));
  return LABELS[path.slice(-2).join(".")] ?? LABELS[key] ?? key;
};

function field(path: (string | number)[], value: unknown): string {
  const name = esc(JSON.stringify(path));
  const label = esc(labelFor(path));
  const key = String(path.at(-1));

  if (key === "theme") {
    const opts = Object.entries(themes)
      .map(([id, t]) => `<option value="${id}" ${id === value ? "selected" : ""}>${esc(t.label)}</option>`)
      .join("");
    return `<label class="mg-field">${label}<select data-path="${name}" data-kind="str">${opts}</select></label>`;
  }
  if (typeof value === "boolean")
    return `<label class="mg-field mg-check"><input type="checkbox" data-path="${name}" data-kind="bool" ${value ? "checked" : ""}>${label}</label>`;
  if (typeof value === "number")
    return `<label class="mg-field">${label}<input type="number" data-path="${name}" data-kind="num" value="${value}"></label>`;
  if (typeof value === "string") {
    if (VN_ISO.test(value))
      return `<label class="mg-field">${label} <small>(giờ Việt Nam)</small><input type="datetime-local" data-path="${name}" data-kind="date" value="${value.slice(0, 16)}"></label>`;
    const long = value.length > 70 || ["bio", "quote", "text", "description"].includes(key);
    return long
      ? `<label class="mg-field">${label}<textarea data-path="${name}" data-kind="str" rows="3">${esc(value)}</textarea></label>`
      : `<label class="mg-field">${label}<input data-path="${name}" data-kind="str" value="${esc(value)}"></label>`;
  }
  if (Array.isArray(value)) {
    if (value.every((v) => typeof v === "string"))
      return `<label class="mg-field">${label}<textarea data-path="${name}" data-kind="lines" rows="${Math.min(Math.max(value.length + 1, 3), 12)}">${esc(value.join("\n"))}</textarea></label>`;
    return `<fieldset class="mg-group"><legend>${label}</legend>${value
      .map((item, i) => `<fieldset class="mg-sub"><legend>${label} ${i + 1}</legend>${fields([...path, i], item)}</fieldset>`)
      .join("")}</fieldset>`;
  }
  if (value && typeof value === "object") return `<fieldset class="mg-group"><legend>${label}</legend>${fields(path, value)}</fieldset>`;
  return "";
}

const fields = (path: (string | number)[], obj: unknown) =>
  Object.entries(obj as Obj)
    .map(([k, v]) => field([...path, k], v))
    .join("");

/** The built-in config with the saved overrides on top. */
const current = () => mergeInto(structuredClone(wedding) as unknown as Obj, settings);

function renderSettings() {
  const panel = $('[data-panel="settings"]');
  panel.innerHTML = `
    <form class="mg-settings" data-settings>
      ${fields([], current())}
      <div class="mg-save">
        <button class="btn btn-ghost" type="button" data-reset>Khôi phục mặc định</button>
        <button class="btn btn-primary" type="submit">Lưu thông số</button>
      </div>
    </form>
    <p class="mg-hint">Ảnh ghi dạng đường dẫn /photos/wedding-xx (không có .webp). Thiệp cập nhật cho khách sau khoảng 1 phút.</p>`;

  const form = $<HTMLFormElement>("[data-settings]", panel);
  form.addEventListener("submit", async (ev) => {
    ev.preventDefault();
    const btn = $<HTMLButtonElement>('button[type="submit"]', form);
    btn.disabled = true;
    try {
      const next = collect(form);
      await api("POST", { action: "saveSettings", settings: next });
      settings = next;
      toast("Đã lưu thông số 💾");
    } catch (e) {
      toast((e as Error).message);
    } finally {
      btn.disabled = false;
    }
  });
  $("[data-reset]", form).addEventListener("click", async () => {
    if (!confirm("Bỏ mọi chỉnh sửa và quay về thông số gốc trong code?")) return;
    try {
      await api("POST", { action: "saveSettings", settings: {} });
      settings = {};
      renderSettings();
      toast("Đã khôi phục mặc định");
    } catch (e) {
      toast((e as Error).message);
    }
  });
}

function collect(form: HTMLFormElement): Obj {
  const out = current();
  for (const el of $$<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>("[data-path]", form)) {
    const path = JSON.parse(el.dataset.path!) as (string | number)[];
    const kind = el.dataset.kind;
    let value: unknown = el.value;
    if (kind === "bool") value = (el as HTMLInputElement).checked;
    else if (kind === "num") value = Number(el.value) || 0;
    else if (kind === "lines") value = el.value.split("\n").map((l) => l.trim()).filter(Boolean);
    else if (kind === "date") value = el.value ? `${el.value.slice(0, 16)}:00+07:00` : "";
    else value = el.value.trim();
    let node = out as Record<string | number, unknown>;
    for (const key of path.slice(0, -1)) node = node[key] as Record<string | number, unknown>;
    node[path.at(-1)!] = value;
  }
  return out;
}

/* ---------- Boot ---------- */

bootTheme();
openDashboard().catch(() => showLogin());
