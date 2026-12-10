import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { chromium } from "playwright-core";
import { preview, prefix } from "./preview.mjs";
import { checkExport } from "./live-smoke.mjs";
const server = await preview(0);
const url = "http://127.0.0.1:" + server.address().port + prefix + "/";
let browser;
try {
  await checkExport(url);
  const executablePath = [
    process.env.CHROME_PATH,
    "/usr/bin/google-chrome",
    "/usr/bin/chromium",
    "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
    "C:/Program Files/Google/Chrome/Application/chrome.exe",
    "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe",
  ].find((p) => p && existsSync(p));
  browser = await chromium.launch({ executablePath, headless: true });
  const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  const sha = "a".repeat(40),
    blob = "b".repeat(40);
  const paths = [];
  await page.route("https://api.github.com/**", async (route) => {
    const path = new URL(route.request().url()).pathname;
    paths.push(path);
    const root = "/repos/test/project";
    const answers = {
      [root]: { default_branch: "main", description: "Shared repository" },
      [root + "/commits/main"]: { sha, commit: { tree: { sha } } },
      [root + "/git/trees/" + sha]: {
        tree: [{ path: "README.md", type: "blob", sha: blob, size: 14 }],
      },
      [root + "/git/blobs/" + blob]: {
        encoding: "base64",
        size: 14,
        content: Buffer.from("Sample project").toString("base64"),
      },
    };
    assert.ok(answers[path]);
    await route.fulfill({ json: answers[path] });
  });
  await page.goto(url + "?repo=test%2Fproject");
  const overview = page
    .getByRole("region", { name: "Repository report" })
    .getByRole("heading", { name: "Overview", exact: true });
  await overview.waitFor();
  assert.equal(
    await page
      .getByText("README.md#L1 ↗", { exact: true })
      .getAttribute("href"),
    "https://github.com/test/project/blob/" + sha + "/README.md#L1",
  );
  await page.reload();
  await overview.waitFor();
  assert.equal(paths.length, 8);
  await page.goto(url);
  await page
    .getByLabel("GitHub repository URL")
    .fill("https://github.com/test/project");
  await page.getByRole("button", { name: "Explore", exact: true }).click();
  await overview.waitFor();
  assert.equal(new URL(page.url()).searchParams.get("repo"), "test/project");
  const requestsBeforeSample = paths.length;
  await page.getByRole("button", { name: "Open sample report" }).click();
  await page.getByText("Offline sample report", { exact: true }).waitFor();
  assert.ok(page.url().includes("?demo=1"));
  await page.reload();
  await overview.waitFor();
  assert.equal(paths.length, requestsBeforeSample);
  assert.equal(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
    true,
  );
  assert.deepEqual(errors, []);
  console.log(
    "Shared URL, refresh, pinned line link, offline sample, mobile width, and browser errors checked.",
  );
} finally {
  await browser?.close();
  server.closeAllConnections();
  await new Promise((done) => server.close(done));
}
