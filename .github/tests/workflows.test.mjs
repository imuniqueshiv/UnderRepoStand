import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { parseDocument } from "yaml";
const read = (path) => readFileSync(path, "utf8");
const pkg = JSON.parse(read("package.json"));
function validateCommands(text) {
  for (const [, script] of text.matchAll(/\bnpm run ([\w:-]+)/g))
    assert.ok(pkg.scripts[script], "Unknown npm script " + script);
  for (const [, path] of text.matchAll(
    /\bnode ((?:\.github\/)?scripts\/[\w./-]+\.mjs)/g,
  ))
    assert.ok(existsSync(path), "Missing " + path);
}
for (const dir of [".github/workflows", ".github/ISSUE_TEMPLATE"]) {
  for (const name of readdirSync(dir).filter((n) => n.endsWith(".yml")))
    test("Valid " + dir + "/" + name, () => {
      const raw = read(dir + "/" + name),
        doc = parseDocument(raw);
      assert.deepEqual(doc.errors, []);
      const yaml = doc.toJS();
      validateCommands(raw);
      if (dir.endsWith("workflows")) {
        assert.ok(yaml.on && yaml.jobs);
        for (const job of Object.values(yaml.jobs)) {
          assert.ok(job["runs-on"]);
          assert.ok(job.steps.every((s) => s.run || s.uses));
          for (const need of [job.needs ?? []].flat())
            assert.ok(yaml.jobs[need]);
        }
        if (yaml.on.pull_request) {
          assert.deepEqual(yaml.permissions, { contents: "read" });
          assert.ok(!raw.includes("secrets."));
        }
        if (yaml.on.pull_request_target) {
          assert.match(raw, /ref: refs\/heads\/main/);
          assert.doesNotMatch(raw, /npm ci|github\.event\.pull_request\.head/);
        }
      }
    });
}
test("package scripts reference existing commands and modules", () => {
  for (const s of Object.values(pkg.scripts)) validateCommands(s);
});
