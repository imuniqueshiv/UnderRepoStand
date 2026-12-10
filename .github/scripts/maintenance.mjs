import { readFile, writeFile } from "node:fs/promises";
import { pathToFileURL } from "node:url";
import { apiClient, base, human, slug } from "./github.mjs";
const definitions = [
  [
    "woc-2027",
    "427951",
    "Winter of Code 2027 contributor issue or pull request",
  ],
  ["good first issue", "7057ff", "A scoped task for a first contribution"],
  ["bug", "d73a4a", "Something is not working"],
  ["enhancement", "a2eeef", "A proposed improvement"],
];
export async function labels(client, apply) {
  const existing = await client.pages(base + "/labels");
  for (const [name, color, description] of definitions) {
    const old = existing.find((l) => l.name.toLowerCase() === name);
    if (old?.color === color && old?.description === description) continue;
    console.log((apply ? "Apply" : "Would apply") + " label " + name);
    if (apply)
      await client.api(
        base + "/labels" + (old ? "/" + encodeURIComponent(old.name) : ""),
        old ? "PATCH" : "POST",
        { name, color, description },
      );
  }
}
const start = "<!-- underrepostand:contributors:start -->",
  end = "<!-- underrepostand:contributors:end -->";
export function gallery(readme, users) {
  if (
    readme.split(start).length !== 2 ||
    readme.split(end).length !== 2 ||
    readme.indexOf(start) > readme.indexOf(end)
  )
    throw new Error("Expected exactly one ordered contributor block");
  const people = users
    .filter(human)
    .sort(
      (a, b) =>
        b.contributions - a.contributions || (a.login < b.login ? -1 : 1),
    );
  const body =
    people
      .map(
        ({ login }) =>
          `[![@${login}](https://github.com/${login}.png?size=48) ${login}](https://github.com/${login})`,
      )
      .join(" · ") ||
    "Contributors will appear after the first contributions land.";
  const eol = readme.includes("\r\n") ? "\r\n" : "\n";
  return (
    readme.slice(0, readme.indexOf(start)) +
    [start, "", body, "", end].join(eol) +
    readme.slice(readme.indexOf(end) + end.length)
  );
}
if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(process.argv[1]).href
) {
  if (process.env.GITHUB_REPOSITORY && process.env.GITHUB_REPOSITORY !== slug)
    throw new Error("Unexpected repository");
  const cli = process.argv.slice(2);
  const apply = cli.includes("--apply");
  if (cli[0] === "labels") await labels(apiClient(), apply);
  else if (cli[0] === "gallery") {
    const old = await readFile("README.md", "utf8");
    const next = gallery(old, await apiClient().pages(base + "/contributors"));
    if (next !== old) {
      console.log(
        next.slice(next.indexOf(start), next.indexOf(end) + end.length),
      );
      if (apply) await writeFile("README.md", next);
    } else console.log("Gallery is current.");
  } else throw new Error("Choose labels or gallery; add --apply to write.");
}
