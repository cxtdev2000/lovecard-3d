import { get } from "@vercel/blob";

/**
 * Card settings edited on /manage: one private blob holding overrides of `src/config/wedding.ts`.
 * The card fetches them before its first render; an empty object means "use the built-in config".
 */

export const SETTINGS_PATH = "config/settings.json";

export async function readSettings(): Promise<Record<string, unknown>> {
  try {
    const res = await get(SETTINGS_PATH, { access: "private" });
    if (!res?.stream) return {};
    const data = JSON.parse(await new Response(res.stream).text());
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
