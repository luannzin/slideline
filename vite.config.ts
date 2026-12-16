import { fileURLToPath } from "node:url";
import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

// No Content-Security-Policy here, unlike Sightline: an HTML deck plays in a sandboxed frame
// whose document inherits the page's policy, so a strict one would stop the deck's own scripts
// and styles. Untrusted markup never enters this page's DOM: HTML and Markdown slides live in
// sandboxed frames with an opaque origin (`pages` in src/lib/deck.ts).

// Link previews need the page's absolute address. On Vercel it's the production domain, read
// before Vite loads the env files so it takes precedence over `.env`'s default.
if (process.env.VERCEL_PROJECT_PRODUCTION_URL && !process.env.VITE_SITE_URL)
  process.env.VITE_SITE_URL = `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`;

export default defineConfig({
  // Relative asset paths, so the same build works at a domain root and under a subpath.
  base: "./",
  plugins: [react(), tailwindcss()],
  resolve: { alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) } },
});
