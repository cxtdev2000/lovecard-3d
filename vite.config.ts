import { defineConfig } from "vite";
import { wedding } from "./src/config/wedding.ts";

/** Public origin, so share previews (Zalo, Facebook) get an absolute og:image URL. */
const SITE_URL = "https://tungvaphuonganh.love";

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;");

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
          .replaceAll("__SITE_URL__", SITE_URL)
          .replaceAll("__HERO_IMAGE__", wedding.heroPhoto),
    },
  ],
  build: {
    target: "es2020",
    cssTarget: "safari14",
    // Extra pages: /invite makes a named link per guest, /manage is the couple's admin.
    rollupOptions: { input: { main: "index.html", invite: "invite.html", manage: "manage.html" } },
  },
});
