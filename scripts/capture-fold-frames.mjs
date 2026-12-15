#!/usr/bin/env node
/**
 * Films the 3D folded invitation at a reference phone size into public/fold-frames/
 * (per screen density: WebP frames + manifest.json) for src/features/fold-frames.ts. Re-run after editing the card
 * on /manage or in src/config (the site falls back to the live 3D card until then):
 *
 *   node scripts/capture-fold-frames.mjs [site URL, default https://tungvaphuonganh.love]
 *
 * Needs Google Chrome (or CHROME=<binary>) and cwebp. Drives headless Chrome over the DevTools
 * protocol with Node's built-in WebSocket, so there is nothing to install.
 */
import { spawn, execFileSync } from "node:child_process";
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const SITE = (process.argv[2] ?? "https://tungvaphuonganh.love").replace(/\/$/, "");
const CHROME = process.env.CHROME ?? "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
const ROOT = new URL("../public/fold-frames/", import.meta.url).pathname;
const VIEW = { width: 390, height: 844 }; // reference phone (iPhone 12–15): sets the panel size and fits
// One set per screen density (public/fold-frames/<n>x/): 3x for sharp phone screens, 2x for the
// rest and for 1–2 GB phones (fold-frames.ts picks), so weak phones download half as much.
const DPRS = [2, 3];
// Filmed box around the panel, CSS px: wider than any phone, so the player can slide a frame
// sideways for the pan between frames without showing its edge.
const BOX = { w: 480, h: 540 };
const MAX_SHIFT = 16; // px the player may slide or rescale a frame before a new one is filmed
const PORT = 9333;

// Same easing and phone camera as src/features/fold-card.ts draw().
const span = (p, from, to) => {
  const t = Math.min(1, Math.max(0, (p - from) / (to - from)));
  return t * t * (3 - 2 * t);
};
const mix = (a, b, t) => a + (b - a) * t;
const pose = (p, fitOne, fitAll) => {
  const lift = span(p, 0, 0.16);
  const a = span(p, 0.06, 0.34);
  const c = span(p, 0.42, 0.7);
  const rest = span(p, 0.86, 1);
  return {
    a,
    c,
    cam: span(p, 0.74, 0.86) * (1 - rest),
    s: mix(mix(1, fitOne, lift), fitAll, rest),
    yaw: 10 * (Math.sin(Math.PI * c) - Math.sin(Math.PI * a)),
    tilt: 12 * rest,
  };
};

/**
 * Frame progress values: a new frame once a fold has turned ~2.5°, or the pan/zoom has gone
 * further than the player can make up by sliding and scaling the last frame (fold-card.ts).
 */
function sample(pw, fitOne, fitAll) {
  const ps = [0];
  let last = pose(0, fitOne, fitAll);
  for (let p = 0.0005; p < 1; p += 0.0005) {
    const q = pose(p, fitOne, fitAll);
    const deg = Math.max(Math.abs(q.a - last.a) * 180, Math.abs(q.c - last.c) * 180, Math.abs(q.yaw - last.yaw), Math.abs(q.tilt - last.tilt));
    const px = Math.max(Math.abs(q.cam - last.cam) * q.s * pw, (Math.abs(q.s - last.s) / last.s) * BOX.w);
    if (deg >= 2.5 || px >= MAX_SHIFT) {
      ps.push(+p.toFixed(4));
      last = q;
    }
  }
  ps.push(1);
  return ps;
}

async function cdp(wsUrl) {
  const ws = new WebSocket(wsUrl);
  await new Promise((ok, fail) => ((ws.onopen = ok), (ws.onerror = fail)));
  let id = 0;
  const pending = new Map();
  const events = new Map();
  ws.onmessage = (m) => {
    const msg = JSON.parse(m.data);
    if (msg.id && pending.has(msg.id)) {
      const { ok, fail } = pending.get(msg.id);
      pending.delete(msg.id);
      msg.error ? fail(new Error(msg.error.message)) : ok(msg.result);
    } else if (msg.method) events.get(msg.method)?.(msg.params);
  };
  const send = (method, params = {}) =>
    new Promise((ok, fail) => {
      pending.set(++id, { ok, fail });
      ws.send(JSON.stringify({ id, method, params }));
    });
  const once = (method) => new Promise((ok) => events.set(method, ok));
  const evaluate = async (expression) => {
    const r = await send("Runtime.evaluate", { expression, awaitPromise: true, returnByValue: true });
    if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description ?? r.exceptionDetails.text);
    return r.result.value;
  };
  return { send, once, evaluate, close: () => ws.close() };
}

rmSync(ROOT, { recursive: true, force: true });
for (const DPR of DPRS) await film(DPR);

async function film(DPR) {
  const OUT = join(ROOT, `${DPR}x`);
  const profile = mkdtempSync(join(tmpdir(), "fold-capture-"));
  const chrome = spawn(CHROME, ["--headless=new", `--remote-debugging-port=${PORT}`, `--user-data-dir=${profile}`, "--hide-scrollbars", "--no-first-run", "about:blank"], {
    stdio: "ignore",
  });
  try {
    let target;
    for (let i = 0; i < 50 && !target; i++) {
      await new Promise((r) => setTimeout(r, 200));
      target = await fetch(`http://127.0.0.1:${PORT}/json/list`)
        .then((r) => r.json())
        .then((list) => list.find((t) => t.type === "page"))
        .catch(() => undefined);
    }
    if (!target) throw new Error("Chrome did not start");
    const page = await cdp(target.webSocketDebuggerUrl);
    await page.send("Page.enable");
    await page.send("Emulation.setDeviceMetricsOverride", { ...VIEW, deviceScaleFactor: DPR, mobile: true });
    await page.send("Emulation.setDefaultBackgroundColorOverride", { color: { r: 0, g: 0, b: 0, a: 0 } });
    const loaded = page.once("Page.loadEventFired");
    await page.send("Page.navigate", { url: `${SITE}/?fold3d` });
    await loaded;

    // Only the card, still, transparent around it, panel fixed in the middle of the screen.
    const ref = await page.evaluate(`(async () => {
      for (let i = 0; i < 100 && !document.querySelector(".fold-card"); i++) await new Promise((r) => setTimeout(r, 100));
      const card = document.querySelector(".fold-card");
      if (!card) throw new Error("no 3D card on the page (tier not full?)");
      // The card stays hidden behind the envelope until it is opened.
      document.querySelector("#envelope")?.click();
      await new Promise((r) => setTimeout(r, 4000));
      // "locked" makes src/features/auto-scroll.ts leave the page alone while filming.
      document.body.classList.add("locked");
      scrollTo(0, 0);
      const style = document.createElement("style");
      style.textContent = \`
        *, *::before, *::after { animation: none !important; transition: none !important; }
        html, body { background: transparent !important; }
        html::before, html::after, body::before, body::after { display: none !important; }
        body * { visibility: hidden !important; }
        .fold-card, .fold-card * { visibility: visible !important; }
        .fold-card [data-guest] { visibility: hidden !important; }
        .hero-fold .hero-stage { opacity: 1 !important; transform: none !important; }\`;
      document.head.append(style);
      for (const img of card.querySelectorAll("img")) img.loading = "eager";
      await Promise.all([...card.querySelectorAll("img")].map((img) => img.decode().catch(() => {})));
      await document.fonts.ready;
      const stage = document.querySelector(".fold-pin .hero-stage");
      const pin = document.querySelector(".fold-pin");
      const pw = stage.offsetWidth, ph = stage.offsetHeight;
      const vw = pin.clientWidth, vh = pin.clientHeight;
      // Pin the panel size before the viewport grows to the filmed box (--pw follows the viewport).
      stage.style.setProperty("--pw", pw + "px");
      Object.assign(stage.style, { position: "fixed", width: pw + "px", height: ph + "px", margin: "0", zIndex: "10" });

      // Same as src/features/fold-frames.ts foldSignature().
      const walk = document.createTreeWalker(card, NodeFilter.SHOW_TEXT);
      let text = "";
      for (let n = walk.nextNode(); n; n = walk.nextNode()) if (!n.parentElement?.closest("[data-guest]")) text += n.nodeValue;
      const imgs = [...card.querySelectorAll("img")].map((i) => i.getAttribute("src")).join("|");
      const css = getComputedStyle(document.documentElement);
      const colours = ["--paper", "--ink", "--wine", "--gold"].map((v) => css.getPropertyValue(v).trim()).join("|");
      const all = text.replace(/\\s+/g, " ").trim() + "#" + imgs + "#" + colours;
      let h = 0x811c9dc5;
      for (let i = 0; i < all.length; i++) h = Math.imul(h ^ all.charCodeAt(i), 0x01000193);
      return {
        sig: (h >>> 0).toString(16),
        pw,
        fitOne: Math.min(1.15, (vw - 40) / pw, (vh - 96) / ph),
        fitAll: Math.min(1, (vw - 48) / (3 * pw), (vh - 96) / ph),
      };
    })()`);

    const FILM = { width: BOX.w, height: Math.max(VIEW.height, BOX.h) };
    await page.send("Emulation.setDeviceMetricsOverride", { ...FILM, deviceScaleFactor: DPR, mobile: true });
    await page.evaluate(`(async () => {
      const stage = document.querySelector(".fold-pin .hero-stage");
      Object.assign(stage.style, { left: (innerWidth - ${ref.pw}) / 2 + "px", top: (innerHeight - stage.offsetHeight) / 2 + "px" });
      await new Promise((r) => setTimeout(r, 500));
    })()`);
    const ps = sample(ref.pw, ref.fitOne, ref.fitAll);
    console.log(`panel ${ref.pw}px, fitOne ${ref.fitOne.toFixed(3)}, fitAll ${ref.fitAll.toFixed(3)}, sig ${ref.sig}, ${ps.length} frames`);
    mkdirSync(OUT, { recursive: true });
    const png = join(profile, "frame.png");
    const clip = { x: (FILM.width - BOX.w) / 2, y: (FILM.height - BOX.h) / 2, width: BOX.w, height: BOX.h, scale: 1 };

    for (const [i, p] of ps.entries()) {
      const q = pose(p, ref.fitOne, ref.fitAll);
      await page.evaluate(`(async () => {
        scrollTo(0, 0);
        const $ = (s) => document.querySelector(".hero-fold " + s);
        $(".fold-move").style.transform = "scale(${q.s})";
        $(".fold-card").style.transform = "rotateX(${q.tilt}deg) rotateY(${q.yaw}deg) translate3d(${-q.cam * ref.pw}px, 0, 0)";
        $(".fold-a").style.transform = "translate3d(0, 0, ${2 * (1 - q.a)}px) rotateY(${180 * (1 - q.a)}deg)";
        $(".fold-c").style.transform = "translate3d(0, 0, ${1 - q.c}px) rotateY(${-180 * (1 - q.c)}deg)";
        $(".fold-a").style.setProperty("--shade", "${(0.5 * Math.sin(Math.PI * q.a)).toFixed(3)}");
        $(".fold-c").style.setProperty("--shade", "${(0.5 * Math.sin(Math.PI * q.c)).toFixed(3)}");
        await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
        if (scrollY) throw new Error("page scrolled while filming");
      })()`);
      const shot = await page.send("Page.captureScreenshot", { format: "png", clip });
      writeFileSync(png, Buffer.from(shot.data, "base64"));
      execFileSync("cwebp", ["-quiet", "-q", "82", "-alpha_q", "90", "-m", "6", png, "-o", join(OUT, `f${i}.webp`)]);
    }

    writeFileSync(join(OUT, "manifest.json"), JSON.stringify({ ...ref, w: BOX.w, h: BOX.h, dpr: DPR, p: ps }));
    page.close();
    console.log(`wrote ${ps.length} frames to ${OUT}`);
  } finally {
    chrome.kill();
    await new Promise((r) => chrome.once("exit", r));
    rmSync(profile, { recursive: true, force: true });
  }
}
