import { del, put } from "@vercel/blob";
import { SETTINGS_PATH, readSettings } from "./settings.js";
import { listReplyPaths, readReply, type Reply } from "./wishes.js";

/**
 * Admin API behind /manage. Login checks ADMIN_USER (default "admin") / ADMIN_PASSWORD from the
 * Vercel env and hands out an HttpOnly cookie signed with the password, valid for a week; changing
 * the password logs every session out.
 */

const COOKIE = "wm_admin";
const TTL_SEC = 7 * 24 * 3600;
const REPLY_PATH = /^rsvp\/[\w.-]+\.json$/;
const MAX_SETTINGS_BYTES = 80_000;

const json = (body: unknown, status = 200, headers: Record<string, string> = {}) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store", ...headers },
  });

const env = (key: string) => (globalThis as { process?: { env: Record<string, string | undefined> } }).process?.env[key];

async function sign(exp: string, password: string) {
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(`manage|${password}`), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const mac = new Uint8Array(await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(exp)));
  return Array.from(mac, (b) => b.toString(16).padStart(2, "0")).join("");
}

/** Constant-time string comparison, so a wrong guess takes as long as a near miss. */
function same(a: string, b: string) {
  let diff = a.length ^ b.length;
  for (let i = 0; i < Math.max(a.length, b.length); i++) diff |= (a.charCodeAt(i) || 0) ^ (b.charCodeAt(i) || 0);
  return diff === 0;
}

async function authed(request: Request) {
  const password = env("ADMIN_PASSWORD");
  const token = request.headers.get("cookie")?.match(new RegExp(`(?:^|;\\s*)${COOKIE}=([^;]+)`))?.[1];
  if (!password || !token) return false;
  const [exp, mac] = token.split(".");
  if (!exp || !mac || Number(exp) * 1000 < Date.now()) return false;
  return same(mac, await sign(exp, password));
}

const cookie = (value: string, maxAge: number) =>
  `${COOKIE}=${value}; Path=/api/manage; Max-Age=${maxAge}; HttpOnly; Secure; SameSite=Strict`;

/** Every reply with its blob path (the id the admin page deletes by). */
async function allReplies() {
  const paths = await listReplyPaths();
  const replies = await Promise.all(paths.map(async (path) => ({ path, reply: await readReply(path) })));
  return replies.filter((r): r is { path: string; reply: Reply } => !!r.reply).map(({ path, reply }) => ({ path, ...reply }));
}

export async function GET(request: Request) {
  if (!(await authed(request))) return json({ error: "Chưa đăng nhập" }, 401);
  const [settings, replies] = await Promise.all([readSettings(), allReplies()]);
  return json({ settings, replies });
}

export async function POST(request: Request) {
  if (!request.headers.get("content-type")?.includes("application/json")) return json({ error: "Sai định dạng" }, 415);
  let body: Record<string, unknown>;
  try {
    body = await request.json();
  } catch {
    return json({ error: "Dữ liệu không hợp lệ" }, 400);
  }

  if (body.action === "login") {
    const password = env("ADMIN_PASSWORD");
    if (!password) return json({ error: "Chưa cấu hình ADMIN_PASSWORD trên Vercel" }, 500);
    const ok = same(String(body.user ?? "").trim(), env("ADMIN_USER") ?? "admin") && same(String(body.pass ?? ""), password);
    if (!ok) {
      await new Promise((r) => setTimeout(r, 800)); // slows down password guessing
      return json({ error: "Sai tài khoản hoặc mật khẩu" }, 401);
    }
    const exp = String(Math.floor(Date.now() / 1000) + TTL_SEC);
    return json({ ok: true }, 200, { "set-cookie": cookie(`${exp}.${await sign(exp, password)}`, TTL_SEC) });
  }
  if (body.action === "logout") return json({ ok: true }, 200, { "set-cookie": cookie("", 0) });

  if (!(await authed(request))) return json({ error: "Phiên đăng nhập đã hết, bạn đăng nhập lại nhé" }, 401);

  if (body.action === "saveSettings") {
    const settings = body.settings;
    if (!settings || typeof settings !== "object" || Array.isArray(settings)) return json({ error: "Thông số không hợp lệ" }, 400);
    const text = JSON.stringify(settings);
    if (text.length > MAX_SETTINGS_BYTES) return json({ error: "Thông số quá lớn" }, 413);
    await put(SETTINGS_PATH, text, { access: "private", contentType: "application/json", addRandomSuffix: false, allowOverwrite: true });
    return json({ ok: true });
  }

  const paths = (Array.isArray(body.paths) ? body.paths : []).map(String).filter((p) => REPLY_PATH.test(p));
  if (!paths.length) return json({ error: "Chưa chọn lời chúc nào" }, 400);

  if (body.action === "deleteReplies") {
    await del(paths);
    return json({ ok: true, deleted: paths.length });
  }
  // Hides the wish text but keeps the RSVP (name, attendance, head count).
  if (body.action === "clearWish") {
    await Promise.all(
      paths.map(async (path) => {
        const reply = await readReply(path);
        if (!reply) return;
        await put(path, JSON.stringify({ ...reply, wish: "" }), { access: "private", contentType: "application/json", addRandomSuffix: false, allowOverwrite: true });
      }),
    );
    return json({ ok: true });
  }
  return json({ error: "Không rõ thao tác" }, 400);
}
