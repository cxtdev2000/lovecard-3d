/**
 * Named invitation links (`/m/<guest name>`, rewritten here by vercel.json): serves the normal card
 * with the guest's name in the title and share-preview tags, so Zalo / Messenger show "Thiệp mời
 * gửi Anh Minh" instead of the generic preview. The card itself reads the name from the path.
 */

const esc = (s: string) =>
  s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

function guestName(url: URL) {
  let raw = url.searchParams.get("to") ?? url.pathname.replace(/^\/m\//, "");
  try {
    raw = decodeURIComponent(raw);
  } catch {
    // Already decoded, or a stray "%": use it as is.
  }
  return raw.replace(/[\u0000-\u001F\u007F]/g, "").trim().slice(0, 60);
}

export async function GET(request: Request) {
  const url = new URL(request.url);
  const page = await fetch(new URL("/index.html", url));
  let html = await page.text();
  const name = guestName(url);

  if (name) {
    const title = esc(`Thiệp mời gửi ${name} 💌`);
    const desc = esc(`Trân trọng kính mời ${name} đến chung vui trong ngày trọng đại của chúng mình.`);
    html = html
      .replace(/<title>[^<]*<\/title>/, `<title>${title}</title>`)
      .replace(/(<meta (?:property|name)="(?:og|twitter):title" content=")[^"]*/g, `$1${title}`)
      .replace(/(<meta (?:name|property)="(?:description|og:description|twitter:description)" content=")[^"]*/g, `$1${desc}`)
      .replace(/(<meta property="og:url" content=")[^"]*/, `$1${esc(url.origin + "/m/" + encodeURIComponent(name))}`);
  }

  return new Response(html, {
    status: page.ok ? 200 : 502,
    headers: {
      "content-type": "text/html; charset=utf-8",
      "cache-control": "public, max-age=0, s-maxage=3600, stale-while-revalidate=86400",
    },
  });
}
