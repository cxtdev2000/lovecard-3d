import { defineConfig, type Plugin } from "vite";
import { wedding } from "./src/config/wedding.ts";
import { themeStyle } from "./src/features/theme.ts";
import { introMarkup, introSig } from "./src/intro-markup.ts";

/** Public origin, so share previews (Zalo, Facebook) get an absolute og:image URL. */
const SITE_URL = "https://tungvaphuonganh.love";

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;");

/**
 * First paint without waiting for any script or request: the card's stylesheet is inlined and the
 * envelope screen (with the default theme colours) is baked into the HTML. The tiny inline script
 * measures the envelope's line art so it draws itself exactly as when the script renders it.
 */
function instantEnvelope(): Plugin {
  // The card's script (rest of the page, /api calls, photos) is not needed to show the envelope, so
  // it starts right after the envelope's largest paint instead of competing with it. Browsers
  // without that entry type (Safari) start it on the next frame; the timer covers background tabs,
  // which never report a paint.
  const boot = (src: string) =>
    `<script>(function(){var go=function(){go=function(){};import(${JSON.stringify(src)})};var P=window.PerformanceObserver,t=P&&P.supportedEntryTypes||[];if(t.indexOf("largest-contentful-paint")>=0)new P(function(){setTimeout(function(){go()})}).observe({type:"largest-contentful-paint",buffered:true});else requestAnimationFrame(function(){setTimeout(function(){go()})});addEventListener("load",function(){setTimeout(function(){go()},1000)})})()</script>`;

  return {
    name: "instant-envelope",
    apply: "build",
    transformIndexHtml: {
      order: "post",
      handler(html, ctx) {
        if (!ctx.filename.endsWith("/index.html") || !ctx.bundle) return html;
        const intro = introMarkup();
        const measure = `<script>document.querySelectorAll("#intro [data-draw]").forEach(function(s){s.querySelectorAll("path").forEach(function(p,k){p.style.setProperty("--len",Math.ceil(p.getTotalLength())+1);p.style.setProperty("--k",k)})})</script>`;
        return html
          .replace(/\s*<link rel="modulepreload"[^>]*>/g, "")
          .replace(/<script type="module"[^>]*src="([^"]+)"[^>]*><\/script>/, (_, src: string) => boot(src))
          .replace(/<link rel="stylesheet"[^>]*href="\/(assets\/[^"]+\.css)"[^>]*>/g, (tag, file: string) => {
            const asset = ctx.bundle?.[file];
            return asset && asset.type === "asset" ? `<style>${String(asset.source)}</style>` : tag;
          })
          .replace("<html lang=\"vi\">", `<html lang="vi" data-theme="${wedding.theme}" style="${themeStyle(wedding.theme)}">`)
          .replace('<div id="app"></div>', `<div id="app" data-intro="${introSig(intro)}">${intro}</div>${measure}`);
      },
    },
  };
}

export default defineConfig({
  plugins: [
    {
      name: "wedding-meta",
      // Title / share-preview tags come from the same config the card renders.
      transformIndexHtml: (html) =>
        html
          .replaceAll("__TITLE__", esc(wedding.title))
          .replaceAll("__DESCRIPTION__", esc(wedding.description))
          .replaceAll("__OG_IMAGE__", `${SITE_URL}/og-share.jpg`)
          .replaceAll("__SITE_URL__", SITE_URL),
    },
    instantEnvelope(),
  ],
  build: {
    target: "es2020",
    cssTarget: "safari14",
    // Extra pages: /invite makes a named link per guest, /manage is the couple's admin.
    rollupOptions: { input: { main: "index.html", invite: "invite.html", manage: "manage.html" } },
  },
});
