import test from "node:test";
import assert from "node:assert/strict";
import { analyze } from "../src/lib/analyze.ts";
import {
  limits,
  parseSlug,
  parseUrl,
  source,
  scan,
} from "../src/lib/repository.ts";
const repo = { owner: "octo", name: "demo" },
  sha = "a".repeat(40),
  blob = "b".repeat(40);
test("canonical repository URLs and validated source anchors", () => {
  assert.deepEqual(parseUrl(" https://github.com/octo/demo.git/ "), repo);
  for (const input of [
    "https://github.com.example/octo/demo",
    "https://user@github.com/octo/demo",
    "https://github.com/octo/demo/issues",
    "https://github.com/octo/..",
    "https://github.com/octo/demo?x",
  ])
    assert.throws(() => parseUrl(input));
  assert.throws(() => parseSlug("x//y"));
  assert.throws(() => source(repo, "main"));
  assert.throws(() => source(repo, sha, "src/../x"));
  assert.equal(
    source(repo, sha, "some #/file.md", 2),
    "https://github.com/octo/demo/blob/" + sha + "/some%20%23/file.md#L2",
  );
});
test("scan pins tree and blobs, bounds concurrency and reports incomplete evidence", async (t) => {
  const names = [
    "README.md",
    "CONTRIBUTING.md",
    "package.json",
    ...Array.from({ length: 12 }, (_, i) => ".github/workflows/" + i + ".yml"),
  ];
  let running = 0,
    peak = 0,
    reads = 0;
  t.mock.method(globalThis, "fetch", async (url: string) => {
    const path = new URL(url).pathname;
    if (path.endsWith("/demo"))
      return Response.json({ default_branch: "feature/dev" });
    if (path.endsWith("/commits/feature%2Fdev"))
      return Response.json({ sha, commit: { tree: { sha: blob } } });
    if (path.endsWith("/git/trees/" + blob))
      return Response.json({
        truncated: true,
        tree: [
          ...names.map((path) => ({ path, type: "blob", sha: blob, size: 80 })),
          {
            path: "pyproject.toml",
            sha: blob,
            type: "blob",
            size: limits.bytes + 1,
          },
        ],
      });
    assert.ok(path.endsWith("/git/blobs/" + blob));
    running++;
    reads++;
    peak = Math.max(peak, running);
    await new Promise((r) => setTimeout(r, 3));
    running--;
    return Response.json({
      encoding: "base64",
      size: 10,
      content: btoa("# Title\n\nPlain evidence"),
    });
  });
  const data = await scan(repo, new AbortController().signal);
  assert.equal(data.commit, sha);
  assert.equal(peak, limits.concurrency);
  assert.equal(reads, limits.files);
  assert.ok(data.notes.some((s) => s.includes("Partial tree")));
  assert.ok(data.notes.some((s) => s.includes("oversized")));
  assert.ok(data.notes.some((s) => s.includes("budget")));
  assert.equal(analyze(data)[0][0].line, 3);
});
for (const [status, headers, match] of [
  [429, {}, /limit/],
  [403, { "x-ratelimit-remaining": "0" }, /limit/],
  [404, {}, /inaccessible/],
  [409, {}, /empty/],
] as const)
  test("GitHub response " + status, async (t) => {
    t.mock.method(
      globalThis,
      "fetch",
      async () =>
        new Response("", {
          status,
          headers: { ...headers } as Record<string, string>,
        }),
    );
    await assert.rejects(scan(repo, new AbortController().signal), match);
  });
test("source-level rate limit retains the tree and accessible findings", async (t) => {
  const results = [
    { default_branch: "main" },
    { sha, commit: { tree: { sha } } },
    { tree: [{ type: "blob", path: "README.md", sha, size: 10 }] },
  ];
  t.mock.method(globalThis, "fetch", async () =>
    results.length
      ? Response.json(results.shift())
      : new Response("", { status: 429 }),
  );
  const s = await scan(repo, new AbortController().signal);
  assert.equal(s.tree.length, 1);
  assert.match(s.notes.join(" "), /limit/);
});
test("cancellation propagates", async (t) => {
  const c = new AbortController();
  c.abort();
  t.mock.method(globalThis, "fetch", async () => c.signal.throwIfAborted());
  await assert.rejects(scan(repo, c.signal), { name: "AbortError" });
});
