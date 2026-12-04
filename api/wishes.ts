import { get, list, put } from "@vercel/blob";

/**
 * Guest book behind the RSVP form. Every reply is one private blob (`rsvp/<time>-<id>.json`), so
 * concurrent guests never overwrite each other and the couple can browse the full replies (head
 * count included) in the Vercel Blob dashboard. GET only exposes name, wish and attendance.
 */

type Attend = "yes" | "maybe" | "no";
export type Reply = { id: string; name: string; attend: Attend; guests: number; wish: string; at: string };
export type PublicWish = Pick<Reply, "id" | "name" | "attend" | "wish" | "at">;

export const PREFIX = "rsvp/";
const MAX_SHOWN = 300;
const ATTENDS: Attend[] = ["yes", "maybe", "no"];

const json = (body: unknown, status = 200, cache = "no-store") =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json; charset=utf-8", "cache-control": cache },
  });

/** Trims, drops control characters and collapses runs of blank lines. */
const clean = (v: unknown, max: number) =>
  String(v ?? "")
    .replace(/[\u0000-\u0009\u000B-\u001F\u007F]/g, "")
    .replace(/\n{3,}/g, "\n\n")
    .trim()
    .slice(0, max);

export async function readReply(pathname: string): Promise<Reply | null> {
  const res = await get(pathname, { access: "private" });
  if (!res?.stream) return null;
  try {
    return JSON.parse(await new Response(res.stream).text()) as Reply;
  } catch {
    return null;
  }
}

/** Every reply blob, newest first (pathnames start with the timestamp). */
export async function listReplyPaths() {
  const pathnames: string[] = [];
  let cursor: string | undefined;
  do {
    const page = await list({ prefix: PREFIX, cursor, limit: 1000 });
    pathnames.push(...page.blobs.map((b) => b.pathname));
    cursor = page.hasMore ? page.cursor : undefined;
  } while (cursor);
  return pathnames.sort().reverse();
}

export async function GET() {
  const pathnames = await listReplyPaths();
  const replies = await Promise.all(pathnames.slice(0, MAX_SHOWN * 2).map(readReply));
  const wishes: PublicWish[] = replies
    .filter((r): r is Reply => !!r?.wish)
    .slice(0, MAX_SHOWN)
    .map(({ id, name, attend, wish, at }) => ({ id, name, attend, wish, at }));

  // A short edge cache keeps a busy wedding day from re-reading every blob on each visit.
  return json({ wishes }, 200, "public, max-age=0, s-maxage=15, stale-while-revalidate=60");
}

export async function POST(request: Request) {
  let body: Record<string, unknown>;
  try {
    body = await request.json();
  } catch {
    return json({ error: "Dữ liệu không hợp lệ" }, 400);
  }
  // Hidden field real guests never fill in: quietly accept bots without storing anything.
  if (clean(body.website, 100)) return json({ ok: true });

  const name = clean(body.name, 60);
  if (!name) return json({ error: "Bạn cho chúng mình biết tên nhé!" }, 400);
  const attend = ATTENDS.includes(body.attend as Attend) ? (body.attend as Attend) : "yes";
  const guests = Math.min(Math.max(Number(body.guests) || 1, 1), 4);

  const at = new Date().toISOString();
  const id = crypto.randomUUID().slice(0, 8);
  const reply: Reply = { id, name, attend, guests: attend === "no" ? 0 : guests, wish: clean(body.wish, 300), at };
  await put(`${PREFIX}${at.replace(/[:.]/g, "-")}-${id}.json`, JSON.stringify(reply), {
    access: "private",
    contentType: "application/json",
    addRandomSuffix: false,
  });
  const { guests: _, ...shown } = reply;
  return json({ ok: true, wish: shown satisfies PublicWish }, 201);
}
