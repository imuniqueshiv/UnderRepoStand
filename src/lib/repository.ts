export type Repo = { owner: string; name: string };
export type Entry = {
  path: string;
  type: "blob" | "tree";
  sha: string;
  size?: number;
  mode?: string;
};
export type Snapshot = {
  repo: Repo;
  commit: string;
  branch: string;
  description: string;
  tree: Entry[];
  files: Record<string, string>;
  notes: string[];
  demo?: boolean;
};
const ownerPattern = /^[a-z\d](?:[a-z\d-]{0,37}[a-z\d])?$/i;
export function parseSlug(slug: string): Repo {
  const parts = slug.split("/");
  if (
    parts.length !== 2 ||
    !ownerPattern.test(parts[0]) ||
    !/^[\w.-]{1,100}$/.test(parts[1]) ||
    /^\.{1,2}$/.test(parts[1])
  )
    throw new Error(
      "Enter a public GitHub repository URL, such as https://github.com/owner/project.",
    );
  return { owner: parts[0], name: parts[1] };
}
export function parseUrl(input: string): Repo {
  const match = /^https:\/\/github\.com\/([^/?#]+)\/([^/?#]+?)\/?$/i.exec(
    input.trim(),
  );
  if (!match)
    throw new Error("Paste the HTTPS URL of a repository on github.com.");
  return parseSlug(match[1] + "/" + match[2].replace(/\.git$/i, ""));
}
export function validPath(path: string) {
  return (
    typeof path === "string" &&
    path.length > 0 &&
    path
      .split("/")
      .every(
        (s) => s && s !== "." && s !== ".." && !/[\\\u0000-\u001f]/.test(s),
      )
  );
}
export function source(
  repo: Repo,
  commit: string,
  path = "",
  line?: number,
  directory = false,
) {
  parseSlug(repo.owner + "/" + repo.name);
  if (!/^[a-f0-9]{40}$/.test(commit) || (path && !validPath(path)))
    throw new Error("Invalid source reference");
  const root = "https://github.com/" + repo.owner + "/" + repo.name;
  return (
    root +
    (path
      ? (directory ? "/tree/" : "/blob/") +
        commit +
        "/" +
        path.split("/").map(encodeURIComponent).join("/")
      : "/tree/" + commit) +
    (path && Number.isSafeInteger(line) && line! > 0 ? "#L" + line : "")
  );
}
export const limits = {
  files: 10,
  bytes: 65536,
  concurrency: 3,
  entries: 5000,
};
export function priority(path: string) {
  if (/^readme(?:\.(?:md|rst|txt))?$/i.test(path)) return 0;
  if (/^(?:\.github\/|docs\/)?contributing(?:\.(?:md|rst|txt))?$/i.test(path))
    return 1;
  if (
    /^(package\.json|pyproject\.toml|Cargo\.toml|go\.mod|pom\.xml|Gemfile|requirements\.txt)$/.test(
      path,
    )
  )
    return 2;
  if (/^\.github\/workflows\/[^/]+\.ya?ml$/i.test(path)) return 3;
  if (
    /^(?:[^/]+\/){1,2}(package\.json|pyproject\.toml|Cargo\.toml|go\.mod)$/.test(
      path,
    )
  )
    return 4;
  return 9;
}
export class RateLimitError extends Error {}
async function request(url: string, signal: AbortSignal) {
  const response = await fetch(url, {
    signal,
    headers: { Accept: "application/vnd.github+json" },
  });
  if (
    response.status === 429 ||
    (response.status === 403 &&
      (response.headers.get("x-ratelimit-remaining") === "0" ||
        response.headers.has("retry-after") ||
        /rate limit/i.test(await response.clone().text())))
  ) {
    const reset = Number(response.headers.get("x-ratelimit-reset"));
    throw new RateLimitError(
      "GitHub's request limit was reached." +
        (reset > 0
          ? " Try again after " +
            new Date(reset * 1000).toLocaleTimeString() +
            "."
          : " Try again later.") +
        " The offline sample is available.",
    );
  }
  if (response.status === 404 || response.status === 403)
    throw new Error(
      "This repository or source is inaccessible. Check the URL and that it is public.",
    );
  if (response.status === 409)
    throw new Error("This repository is empty. Choose one with a commit.");
  if (!response.ok)
    throw new Error(
      "GitHub returned HTTP " + response.status + ". Try again later.",
    );
  return response.json();
}
export async function scan(repo: Repo, signal: AbortSignal): Promise<Snapshot> {
  parseSlug(repo.owner + "/" + repo.name);
  const base = "https://api.github.com/repos/" + repo.owner + "/" + repo.name;
  const meta = await request(base, signal);
  if (meta.private) throw new Error("Choose a public repository.");
  const branch = meta.default_branch;
  if (!branch) throw new Error("This repository has no default branch.");
  const head = await request(
    base + "/commits/" + encodeURIComponent(branch),
    signal,
  );
  const commit = head.sha,
    treeId = head.commit?.tree?.sha;
  if (!/^[0-9a-f]{40}$/.test(commit) || !/^[0-9a-f]{40}$/.test(treeId))
    throw new Error("GitHub returned an invalid revision.");
  const listing = await request(
    base + "/git/trees/" + treeId + "?recursive=1",
    signal,
  );
  const tree: Entry[] = listing.tree
    .slice(0, limits.entries)
    .filter(
      (e: Entry) =>
        validPath(e.path) && (e.type === "blob" || e.type === "tree"),
    );
  const notes: string[] = [];
  if (listing.truncated || listing.tree.length > limits.entries)
    notes.push(
      "Partial tree. Only entries returned within the scan limit are shown.",
    );
  const candidates = tree
    .filter((e) => e.type === "blob" && priority(e.path) < 9)
    .sort(
      (a, b) =>
        priority(a.path) - priority(b.path) || (a.path < b.path ? -1 : 1),
    );
  const eligible = candidates.filter(
    (e) =>
      e.mode !== "120000" &&
      Number.isSafeInteger(e.size) &&
      e.size! <= limits.bytes &&
      /^[a-f0-9]{40}$/.test(e.sha),
  );
  if (eligible.length < candidates.length)
    notes.push(
      "Skipped " +
        (candidates.length - eligible.length) +
        " oversized, symbolic, or unreadable file(s).",
    );
  if (eligible.length > limits.files)
    notes.push(
      "Text file budget reached. Additional evidence files were skipped.",
    );
  const files: Record<string, string> = {};
  const queue = eligible.slice(0, limits.files);
  let limited = false;
  async function worker() {
    while (!limited && queue.length) {
      const entry = queue.shift()!;
      try {
        const data = await request(base + "/git/blobs/" + entry.sha, signal);
        if (
          data.encoding !== "base64" ||
          typeof data.content !== "string" ||
          data.size > limits.bytes ||
          data.content.length > limits.bytes * 1.5
        )
          throw new Error("Unreadable");
        const bytes = Uint8Array.from(atob(data.content), (c) =>
          c.charCodeAt(0),
        );
        if (bytes.length > limits.bytes || bytes.includes(0))
          throw new Error("Binary");
        files[entry.path] = new TextDecoder("utf-8", { fatal: true }).decode(
          bytes,
        );
      } catch (error) {
        signal.throwIfAborted();
        if (error instanceof RateLimitError) {
          if (!limited) notes.push(error.message);
          limited = true;
        } else notes.push("Could not read " + entry.path + ".");
      }
    }
  }
  await Promise.all(Array.from({ length: limits.concurrency }, worker));
  return {
    repo,
    commit,
    branch,
    description: typeof meta.description === "string" ? meta.description : "",
    tree,
    files,
    notes,
  };
}
