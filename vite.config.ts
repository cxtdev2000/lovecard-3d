import { defineConfig } from "vite";
import { wedding } from "./src/config/wedding.ts";

/** Public origin, so share previews (Zalo, Facebook) get an absolute og:image URL. */
const SITE_URL = "https://wedding.maverick.io.vn";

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
          .replaceAll("__OG_IMAGE__", `${SITE_URL}${wedding.heroPhoto}.webp`)
          .replaceAll("__HERO_IMAGE__", wedding.heroPhoto),
    },
  ],
  build: { target: "es2020", cssTarget: "safari14" },
});
