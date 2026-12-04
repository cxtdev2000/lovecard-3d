/** Invited guest's name from a named link (`/m/Anh%20Minh`) or the older `?to=Anh%20Minh`. */
export function guestName() {
  let raw = new URLSearchParams(location.search).get("to") ?? location.pathname.match(/^\/m\/(.+)/)?.[1] ?? "";
  try {
    raw = decodeURIComponent(raw);
  } catch {
    // A stray "%" in a hand-typed link: keep the text as is.
  }
  return raw.trim().slice(0, 60);
}
