import { PutCommand, QueryCommand } from "@aws-sdk/lib-dynamodb";
import { TABLE, db } from "./db.js";

/**
 * Guest book behind the RSVP form. Every reply is one DynamoDB item (pk "reply", sk
 * `rsvp/<time>-<id>.json`), so concurrent guests never overwrite each other; /manage shows the full
 * replies (head count included). GET only exposes name, wish and attendance.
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

export const REPLY_PK = "reply";

/** Every reply with its sort key (`path`, the id /manage deletes by), newest first. */
export async function allReplies(limit = Infinity) {
  const out: (Reply & { path: string })[] = [];
  let start: Record<string, unknown> | undefined;
  do {
    const page = await db.send(
      new QueryCommand({
        TableName: TABLE,
        KeyConditionExpression: "pk = :pk",
        ExpressionAttributeValues: { ":pk": REPLY_PK },
        ScanIndexForward: false,
        ExclusiveStartKey: start,
      }),
    );
    for (const { pk: _, sk, ...reply } of page.Items ?? []) out.push({ ...(reply as Reply), path: sk as string });
    start = page.LastEvaluatedKey;
  } while (start && out.length < limit);
  return out;
}

export async function GET() {
  const replies = await allReplies(MAX_SHOWN * 2);
  const wishes: PublicWish[] = replies
    .filter((r) => !!r.wish)
    .slice(0, MAX_SHOWN)
    .map(({ id, name, attend, wish, at }) => ({ id, name, attend, wish, at }));

  // A short edge cache keeps a busy wedding day from re-reading the table on each visit.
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
  const sk = `${PREFIX}${at.replace(/[:.]/g, "-")}-${id}.json`;
  await db.send(new PutCommand({ TableName: TABLE, Item: { pk: REPLY_PK, sk, ...reply } }));
  const { guests: _, ...shown } = reply;
  return json({ ok: true, wish: shown satisfies PublicWish }, 201);
}
