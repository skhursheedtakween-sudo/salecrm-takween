import { defineConfig, loadEnv, type Plugin } from "vite";
import react from "@vitejs/plugin-react";
import path from "node:path";
import fs from "node:fs";

/**
 * Production-only security steps:
 * 1. Remove the mock service worker from the build (kept only in `npm run build:demo`).
 * 2. Add a Content-Security-Policy so the page can only load its own code and talk to the API.
 *    (Headers such as frame-ancestors / HSTS must be set on the web server — see README.)
 */
function productionSecurity(apiBase: string, demo: boolean): Plugin {
  let outDir = "dist";
  let apiOrigin = "";
  try {
    apiOrigin = apiBase ? new URL(apiBase).origin : "";
  } catch {
    apiOrigin = ""; // relative base such as "/api" → same origin
  }
  const csp = [
    "default-src 'self'",
    "script-src 'self'",
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data:",
    "font-src 'self'",
    "connect-src 'self'" + (apiOrigin ? " " + apiOrigin : ""),
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
  ].join("; ");
  return {
    name: "production-security",
    apply: "build",
    configResolved(c) {
      outDir = path.resolve(c.root, c.build.outDir);
    },
    transformIndexHtml(html) {
      return html.replace("<head>", `<head>\n    <meta http-equiv="Content-Security-Policy" content="${csp}" />`);
    },
    closeBundle() {
      // The demo build keeps the mock worker; the real production build never ships it.
      if (!demo) fs.rmSync(path.join(outDir, "mockServiceWorker.js"), { force: true });
    },
  };
}

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), "VITE_");
  return {
    plugins: [react(), productionSecurity(env.VITE_API_BASE_URL || "", mode === "demo")],
    resolve: { alias: { "@": path.resolve(__dirname, "src") } },
    build: { sourcemap: false },
  };
});
