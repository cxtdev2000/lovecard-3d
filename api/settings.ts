import { GetCommand } from "@aws-sdk/lib-dynamodb";
import { TABLE, db } from "./db.js";

/**
 * Card settings edited on /manage: one DynamoDB item holding overrides of `src/config/wedding.ts`.
 * The card fetches them before its first render; an empty object means "use the built-in config".
 */

export const SETTINGS_KEY = { pk: "settings", sk: "current" };

export async function readSettings(): Promise<Record<string, unknown>> {
  try {
    const res = await db.send(new GetCommand({ TableName: TABLE, Key: SETTINGS_KEY }));
    if (typeof res.Item?.data !== "string") return {};
    const data = JSON.parse(res.Item.data);
    return data && typeof data === "object" && !Array.isArray(data) ? data : {};
  } catch {
    // Not saved yet, or unreadable: the card falls back to its built-in config.
    return {};
  }
}

export async function GET() {
  return new Response(JSON.stringify(await readSettings()), {
    headers: {
      "content-type": "application/json; charset=utf-8",
      // Short edge cache: a save on /manage shows up for guests within about a minute.
      "cache-control": "public, max-age=0, s-maxage=10, stale-while-revalidate=60",
    },
  });
}
