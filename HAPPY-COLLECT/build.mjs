import { cp, mkdir, writeFile } from "node:fs/promises";

const raw = process.env.HAPPY_API_BASE_URL;
if (!raw) throw new Error("HAPPY_API_BASE_URL is required");

const api = new URL(raw);
if (
  api.username ||
  api.password ||
  api.pathname !== "/" ||
  api.search ||
  api.hash ||
  (api.protocol !== "https:" &&
    !(api.protocol === "http:" && ["localhost", "127.0.0.1"].includes(api.hostname)))
)
  throw new Error("Use an HTTPS API origin, or loopback HTTP for local tests");

const files = [
  "index.html",
  "app.js",
  "intake-contract.js",
  "registration-config.js",
  "style.css",
  "favicon.svg",
  "favicon.ico",
  "favicon-96x96.png",
  "apple-touch-icon.png",
  "site.webmanifest",
  "web-app-manifest-192x192.png",
  "web-app-manifest-512x512.png",
];

await mkdir("dist", { recursive: true });
for (const file of files) await cp(file, "dist/" + file);
await writeFile(
  "dist/config.js",
  "window.HAPPY_CONFIG = " + JSON.stringify({ apiBaseUrl: api.origin }) + ";\n",
);
console.log("Built HAPPY-COLLECT for the HAPPY public intake API.");
