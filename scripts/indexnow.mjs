#!/usr/bin/env node
// Tells IndexNow-aware search engines (Bing, Yandex, Seznam, Naver and the
// engines that read from them) which URLs exist, so new pages are found
// without waiting for a recrawl. Run after a deploy: `npm run indexnow`.
// The key is public by design; it only proves we control the site, and the
// matching file lives at the site root (public/<key>.txt).
import { readFile, readdir } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const HOST = "movieauditor.org";
const SITE = `https://${HOST}`;

const keyFile = (await readdir(join(ROOT, "public"))).find((f) => /^[0-9a-f]{32}\.txt$/.test(f));
if (!keyFile) throw new Error("No IndexNow key file found in public/");
const key = keyFile.replace(".txt", "");

const sitemap = await readFile(join(ROOT, "dist", "sitemap.xml"), "utf8");
const urlList = [...sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]);
if (urlList.length === 0) throw new Error("dist/sitemap.xml has no URLs; run `npm run build` first");

// The protocol accepts up to 10,000 URLs per request.
for (let i = 0; i < urlList.length; i += 10000) {
  const res = await fetch("https://api.indexnow.org/indexnow", {
    method: "POST",
    headers: { "Content-Type": "application/json; charset=utf-8" },
    body: JSON.stringify({
      host: HOST,
      key,
      keyLocation: `${SITE}/${keyFile}`,
      urlList: urlList.slice(i, i + 10000),
    }),
  });
  console.log(`IndexNow: submitted ${Math.min(10000, urlList.length - i)} URLs, HTTP ${res.status}`);
  if (res.status >= 400) {
    console.error(await res.text());
    process.exitCode = 1;
  }
}
