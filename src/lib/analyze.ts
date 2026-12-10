import { priority, type Snapshot } from "./repository.ts";
export type Finding = {
  text: string;
  path: string;
  line?: number;
  directory?: boolean;
};
export const sections = [
  "Overview",
  "File Structure",
  "Architecture and System Design",
  "Workflow and Data Flow",
  "Development and Contribution",
] as const;
export const empty = [
  "No README summary or repository description was found.",
  "No visible entries in this tree.",
  "No supported manifest was readable.",
  "No supported workflow steps were visible.",
  "No contribution guide or package scripts were found.",
];
export function analyze(s: Snapshot): Finding[][] {
  const rows: Finding[][] = sections.map(() => []);
  if (s.description) rows[0].push({ text: s.description, path: "" });
  for (const e of s.tree.filter((e) => !e.path.includes("/")).slice(0, 16))
    rows[1].push({
      text: e.path + (e.type === "tree" ? "/" : ""),
      path: e.path,
      directory: e.type === "tree",
    });
  for (const [path, body] of Object.entries(s.files).sort(([a], [b]) =>
    a.localeCompare(b),
  )) {
    const lines = body.split(/\r?\n/);
    const add = (section: number, index: number, text: string) =>
      rows[section].push({ text, path, line: index + 1 });
    const kind = priority(path);
    if (kind === 0) {
      const i = lines.findIndex((l) => /^\s*[\p{L}\p{N}]/u.test(l));
      if (i >= 0) add(0, i, lines[i].slice(0, 320));
      else rows[0].push({ text: "Read the project introduction.", path });
    }
    if (kind === 1) {
      const i = lines.findIndex((l) => /^\s*[\p{L}\p{N}]/u.test(l));
      if (i >= 0) add(4, i, lines[i].slice(0, 320));
      else rows[4].push({ text: "Open the contribution guide.", path });
    }
    if (kind === 2 || kind === 4) {
      rows[2].push({ text: "Project manifest at " + path, path });
      if (path.endsWith("package.json")) {
        try {
          const pkg = JSON.parse(body);
          const deps = Object.keys(pkg.dependencies ?? {}).slice(0, 6);
          if (deps.length)
            rows[2].push({
              text: "Runtime dependencies include " + deps.join(", ") + ".",
              path,
            });
          for (const [key, val] of Object.entries(pkg.scripts ?? {})
            .filter(([, v]) => typeof v === "string")
            .slice(0, 5))
            rows[4].push({
              text: key + " → " + String(val).slice(0, 160),
              path,
            });
        } catch {
          rows[2].push({
            text: "Package details unavailable. The manifest could not be parsed.",
            path,
          });
        }
      }
    }
    if (kind === 3) {
      rows[3].push({
        text: "GitHub Actions workflow · " + path.split("/").pop(),
        path,
      });
      let count = 0;
      lines.forEach((l, i) => {
        const m = /^\s*-\s+(?:uses|run):\s+(.+)/.exec(l);
        if (m && count++ < 3) add(3, i, m[1].slice(0, 160));
      });
    }
  }
  return rows;
}
