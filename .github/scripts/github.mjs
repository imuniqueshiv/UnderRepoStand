export const slug = "imuniqueshiv/UnderRepoStand";
export const bot = "github-actions[bot]";
export const hour = 3600000;
export const base = "/repos/" + slug;
export function apiClient(token = process.env.GITHUB_TOKEN) {
  async function api(path, method = "GET", body) {
    const res = await fetch("https://api.github.com" + path, {
      method,
      redirect: "manual",
      headers: {
        Accept: "application/vnd.github+json",
        ...(body ? { "Content-Type": "application/json" } : {}),
        "X-GitHub-Api-Version": "2022-11-28",
        ...(token ? { Authorization: "Bearer " + token } : {}),
      },
      ...(body ? { body: JSON.stringify(body) } : {}),
    });
    if (!res.ok)
      throw Object.assign(
        new Error(method + " " + path + " returned " + res.status),
        { status: res.status },
      );
    if (res.status === 204) return null;
    return res.json();
  }
  async function pages(path, key) {
    const all = [];
    for (let page = 1; ; page++) {
      const data = await api(
        path + (path.includes("?") ? "&" : "?") + "per_page=100&page=" + page,
      );
      const batch = key ? data[key] : data;
      all.push(...batch);
      if (batch.length < 100) return all;
    }
  }
  async function graph(query, variables) {
    const res = await api("/graphql", "POST", { query, variables });
    if (res.errors) throw new Error("GitHub could not resolve linked records");
    return res.data;
  }
  return { api, pages, graph };
}
export function human(user) {
  return user?.type === "User" && /^[a-z\d-]+$/i.test(user.login);
}
export async function maintainer(client, login) {
  try {
    const data = await client.api(
      base + "/collaborators/" + encodeURIComponent(login) + "/permission",
    );
    return ["admin", "maintain", "write"].includes(data.permission);
  } catch (e) {
    if (e.status === 404) return false;
    throw e;
  }
}
export const marker = (key) => "<!-- underrepostand:" + key + " -->";
export function ownComment(records, key) {
  return records.find(
    (c) =>
      c.user?.login === bot &&
      c.user.type === "Bot" &&
      c.body?.startsWith(marker(key) + "\n"),
  );
}
export async function comment(client, n, key, text, records) {
  const comments =
    records ?? (await client.pages(base + "/issues/" + n + "/comments"));
  const old = ownComment(comments, key),
    body = marker(key) + "\n" + text;
  if (old?.body === body) return;
  if (old)
    await client.api(base + "/issues/comments/" + old.id, "PATCH", { body });
  else await client.api(base + "/issues/" + n + "/comments", "POST", { body });
}
export async function currentIssue(client, n) {
  if (!Number.isSafeInteger(n) || n < 1) return null;
  try {
    const i = await client.api(base + "/issues/" + n);
    return i.repository_url === "https://api.github.com" + base &&
      i.number === n
      ? i
      : null;
  } catch (e) {
    if ([301, 404, 410].includes(e.status)) return null;
    throw e;
  }
}
export async function linked(client, number, pr) {
  const field = pr ? "pullRequest" : "issue";
  const conn = pr
    ? "closingIssuesReferences"
    : "closedByPullRequestsReferences";
  const extra = pr ? "" : "includeClosedPrs:true,";
  const selection = pr ? "number" : "state closedAt";
  let cursor = null;
  const result = [];
  do {
    const q =
      'query($number:Int!,$cursor:String){repository(owner:"imuniqueshiv",name:"UnderRepoStand"){' +
      field +
      "(number:$number){" +
      conn +
      "(" +
      extra +
      "first:100,after:$cursor){nodes{" +
      selection +
      " repository{nameWithOwner}} pageInfo{hasNextPage endCursor}}}}}";
    const d = await client.graph(q, { number, cursor });
    const page = d.repository[field][conn];
    result.push(
      ...page.nodes.filter(
        (x) => x.repository.nameWithOwner.toLowerCase() === slug.toLowerCase(),
      ),
    );
    cursor = page.pageInfo.hasNextPage ? page.pageInfo.endCursor : null;
  } while (cursor);
  return result;
}
