import { spawnSync } from "node:child_process";
import { existsSync } from "node:fs";
function git(args) {
  const r = spawnSync("git", args, {
    encoding: "utf8",
    maxBuffer: 32 * 1024 * 1024,
  });
  return r.status === 0 ? r.stdout : null;
}
const base =
  git(["merge-base", "HEAD", "origin/main"])?.trim() ||
  git(["rev-parse", "--verify", "HEAD^"])?.trim();
const diff = base
  ? git(["diff", "--name-only", "--diff-filter=ACMRT", "-z", base, "--"])
  : null;
const untracked = git(["ls-files", "--others", "--exclude-standard", "-z"]);
const files =
  diff === null || untracked === null
    ? ["."]
    : [
        ...new Set(
          (diff + untracked).split("\0").filter((f) => f && existsSync(f)),
        ),
      ];
if (files[0] === ".")
  console.log("No usable comparison base; checking the full project.");
for (let i = 0; i < files.length; i += 40) {
  const r = spawnSync(
    process.execPath,
    [
      "node_modules/prettier/bin/prettier.cjs",
      "--check",
      "--ignore-unknown",
      "--",
      ...files.slice(i, i + 40),
    ],
    { stdio: "inherit" },
  );
  if (r.status !== 0) process.exit(r.status ?? 1);
}
