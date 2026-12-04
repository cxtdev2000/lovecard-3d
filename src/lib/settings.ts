import { wedding } from "../config/wedding";

/**
 * Overrides saved on /manage (api/settings.ts) are merged into the built-in config before the card
 * renders, so the couple can change names, times, places and texts without a redeploy.
 */

type Obj = Record<string, unknown>;
const isObj = (v: unknown): v is Obj => !!v && typeof v === "object" && !Array.isArray(v);

/** Copies `src` onto `target`: objects merge key by key, everything else (arrays included) replaces. */
export function mergeInto(target: Obj, src: unknown) {
  if (!isObj(src)) return target;
  for (const [key, value] of Object.entries(src)) {
    if (isObj(target[key]) && isObj(value)) mergeInto(target[key] as Obj, value);
    else if (value !== undefined && value !== null) target[key] = value;
  }
  return target;
}

/** Waits at most `timeoutMs`; a slow or failed fetch just keeps the built-in config. */
export async function applySettings(timeoutMs = 1500) {
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), timeoutMs);
  try {
    const res = await fetch("/api/settings", { signal: ctl.signal, headers: { accept: "application/json" } });
    if (res.ok && res.headers.get("content-type")?.includes("json")) mergeInto(wedding as unknown as Obj, await res.json());
  } catch {
    // Offline, blocked or timed out.
  } finally {
    clearTimeout(timer);
  }
}
