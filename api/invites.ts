import { BatchWriteCommand, QueryCommand } from "@aws-sdk/lib-dynamodb";
import { TABLE, db } from "./db.js";

/**
 * Shared list behind /invite: every named link made on any device is one DynamoDB item
 * (pk "invite", sk = guest name), so the couple and their parents see and reuse the same list.
 */

type Invite = { name: string; at: number };

const PK = "invite";
const MAX_BATCH = 200;

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" },
  });

/** Same rule as the page: "/" would split the path, and the card shows at most 60 characters. */
const tidy = (v: unknown) =>
  String(v ?? "")
    .replace(/[\u0000-\u001F\u007F/\\]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 60);

async function allInvites() {
  const out: Invite[] = [];
  let start: Record<string, unknown> | undefined;
  do {
    const page = await db.send(
      new QueryCommand({
        TableName: TABLE,
        KeyConditionExpression: "pk = :pk",
        ExpressionAttributeValues: { ":pk": PK },
        ExclusiveStartKey: start,
      }),
    );
    for (const it of page.Items ?? []) out.push({ name: it.name as string, at: Number(it.at) || 0 });
    start = page.LastEvaluatedKey;
  } while (start);
  return out.sort((a, b) => b.at - a.at);
}

/** BatchWrite takes 25 requests per call; retries whatever DynamoDB hands back unprocessed. */
async function write(requests: Record<string, unknown>[]) {
  for (let i = 0; i < requests.length; i += 25) {
    let items: Record<string, unknown>[] | undefined = requests.slice(i, i + 25);
    for (let tries = 0; items?.length && tries < 5; tries++) {
      const res = await db.send(new BatchWriteCommand({ RequestItems: { [TABLE]: items } }));
      items = res.UnprocessedItems?.[TABLE] as Record<string, unknown>[] | undefined;
    }
  }
}

export async function GET() {
  return json({ invites: await allInvites() });
}

/** Body `{ invites: [{ name, at? }] }` adds or refreshes links (re-creating a name moves it to the top). */
export async function POST(request: Request) {
  let body: { invites?: unknown };
  try {
    body = await request.json();
  } catch {
    return json({ error: "Dữ liệu không hợp lệ" }, 400);
  }
  const now = Date.now();
  const seen = new Set<string>();
  const items: Invite[] = [];
  for (const raw of Array.isArray(body.invites) ? body.invites.slice(0, MAX_BATCH) : []) {
    const name = tidy((raw as Invite)?.name);
    if (!name || seen.has(name)) continue;
    seen.add(name);
    const at = Number((raw as Invite).at);
    items.push({ name, at: at > 0 && at <= now ? at : now });
  }
  if (!items.length) return json({ error: "Bạn nhập ít nhất một tên khách mời nhé!" }, 400);
  await write(items.map((i) => ({ PutRequest: { Item: { pk: PK, sk: i.name, ...i } } })));
  return json({ invites: await allInvites() }, 201);
}

/** Body `{ name }` removes one link from the list, `{ all: true }` clears it. Sent links keep working. */
export async function DELETE(request: Request) {
  let body: { name?: unknown; all?: unknown };
  try {
    body = await request.json();
  } catch {
    return json({ error: "Dữ liệu không hợp lệ" }, 400);
  }
  const names = body.all === true ? (await allInvites()).map((i) => i.name) : [tidy(body.name)].filter(Boolean);
  await write(names.map((name) => ({ DeleteRequest: { Key: { pk: PK, sk: name } } })));
  return json({ invites: await allInvites() });
}
