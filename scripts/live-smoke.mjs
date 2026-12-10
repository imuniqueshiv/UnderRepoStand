import assert from "node:assert/strict";
import { pathToFileURL } from "node:url";
export async function checkExport(url) {
  const res = await fetch(url);
  assert.equal(res.status, 200);
  const html = await res.text();
  assert.match(html, /UnderRepoStand/);
  const src = html.match(
    /<script[^>]+src="([^"]+\/_next\/static\/[^"]+\.js[^"]*)"/,
  )?.[1];
  assert.ok(src, "Missing prefixed Next.js script");
  const asset = new URL(src, url);
  assert.equal(asset.origin, new URL(url).origin);
  assert.ok(asset.pathname.startsWith("/UnderRepoStand/_next/"));
  const js = await fetch(asset);
  assert.equal(js.status, 200);
  assert.match(js.headers.get("content-type") ?? "", /javascript/);
  console.log("Served " + url + " and " + asset.pathname);
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href)
  await checkExport("https://imuniqueshiv.github.io/UnderRepoStand/");
