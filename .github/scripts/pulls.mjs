import {
  base,
  slug,
  comment,
  currentIssue,
  hour,
  human,
  linked,
  maintainer,
} from "./github.mjs";
export async function onboard(client, issue) {
  if (!human(issue.user) || (await maintainer(client, issue.user.login)))
    return;
  if (!issue.labels.some((l) => l.name === "woc-2027"))
    await client.api(base + "/issues/" + issue.number + "/labels", "POST", {
      labels: ["woc-2027"],
    });
  const earliest = await client.api(
    base +
      "/issues?state=all&sort=created&direction=asc&per_page=1&creator=" +
      encodeURIComponent(issue.user.login),
  );
  if (
    earliest[0]?.id === issue.id ||
    (issue.pull_request &&
      ["FIRST_TIMER", "FIRST_TIME_CONTRIBUTOR"].includes(
        issue.author_association,
      ))
  )
    await comment(
      client,
      issue.number,
      "welcome",
      "Welcome to UnderRepoStand! Our [contributor guide](https://github.com/" +
        slug +
        "/blob/main/CONTRIBUTING.md) walks through setup, claiming an issue, and opening a PR.",
    );
}
export function eligibleToClose(pr, now) {
  return (
    pr.state === "open" &&
    !pr.draft &&
    !pr.merged &&
    now - Date.parse(pr.created_at) >= 48 * hour
  );
}
export async function pull(
  client,
  n,
  { mode = "off", now = Date.now(), expectedId } = {},
) {
  if (!Number.isSafeInteger(n) || n < 1) return;
  const path = base + "/pulls/" + n;
  const pr = await client.api(path);
  if (pr.base.repo.full_name !== slug || (expectedId && pr.id !== expectedId))
    return;
  if (pr.state === "closed") {
    if (pr.merged && human(pr.user))
      await comment(
        client,
        n,
        "merged",
        "Thank you @" + pr.user.login + " for your merged contribution!",
      );
    return;
  }
  if (mode !== "off" && eligibleToClose(pr, now)) {
    const fresh = await client.api(path);
    if (
      fresh.id !== pr.id ||
      fresh.base.repo.full_name !== slug ||
      !eligibleToClose(fresh, now) ||
      fresh.head.sha !== pr.head.sha ||
      fresh.updated_at !== pr.updated_at
    )
      return;
    if (mode === "close") {
      await client.api(path, "PATCH", { state: "closed" });
      await comment(
        client,
        n,
        "age-closure",
        "Closed under the maintainer-enabled 48-hour open-PR policy. Contact a maintainer to reopen.",
      );
      return;
    }
    console.log("Dry run: eligible to close PR #" + n);
  }
  const refs = await linked(client, n, true);
  const issues = await Promise.all(
    refs.map((r) => currentIssue(client, r.number)),
  );
  const runs = await client.pages(
    base +
      "/actions/workflows/ci.yml/runs?event=pull_request&head_sha=" +
      encodeURIComponent(pr.head.sha),
    "workflow_runs",
  );
  const run = runs
    .filter(
      (r) =>
        r.head_repository?.id === pr.head.repo?.id &&
        r.head_branch === pr.head.ref &&
        (!r.pull_requests.length ||
          r.pull_requests.some((p) => p.number === n)),
    )
    .sort((a, b) => b.run_number - a.run_number)[0];
  const ci = run?.conclusion ?? run?.status ?? "pending";
  const review = await client.graph(
    'query($n:Int!){repository(owner:"imuniqueshiv",name:"UnderRepoStand"){pullRequest(number:$n){reviewDecision}}}',
    { n },
  );
  let changesRequested =
    review.repository.pullRequest.reviewDecision === "CHANGES_REQUESTED";
  if (!pr.draft && !review.repository.pullRequest.reviewDecision) {
    const latest = new Map();
    for (const r of await client.pages(path + "/reviews"))
      if (
        human(r.user) &&
        ["APPROVED", "CHANGES_REQUESTED", "DISMISSED"].includes(r.state)
      )
        latest.set(r.user.id, r.state);
    changesRequested = [...latest.values()].includes("CHANGES_REQUESTED");
  }
  const clean = (pr.body ?? "")
    .replace(/<!--[\s\S]*?-->/g, "")
    .split("\n")
    .filter(
      (l) =>
        !/^\s*(?:#|[-*] \[[ x]\]|(?:close[sd]?|fix(?:es|ed)?|resolve[sd]?)\s+#|$)/i.test(
          l,
        ),
    )
    .join("")
    .trim();
  const check = (ok, label) => "- [" + (ok ? "x" : " ") + "] " + label;
  const body = [
    pr.draft
      ? "**Draft contribution checklist**"
      : "**Contribution checklist**",
    check(clean.length >= 12, "Describe the change"),
    check(refs.length > 0, "Link a local issue with a closing keyword"),
    check(
      issues.some((i) => i?.assignees.some((a) => a.login === pr.user.login)),
      "PR author assigned to a linked issue",
    ),
    check(ci === "success", "Validation: " + ci),
    "The required CI check determines merge readiness.",
  ];
  if (!pr.draft && ["failure", "timed_out", "action_required"].includes(ci))
    body.push(
      "Please open the failed validation run, fix the reported error and push the correction.",
    );
  if (!pr.draft && changesRequested)
    body.push(
      "A reviewer requested changes. Address the feedback and request another review.",
    );
  const fresh = await client.api(path);
  if (
    fresh.state !== "open" ||
    fresh.draft !== pr.draft ||
    fresh.updated_at !== pr.updated_at ||
    fresh.head.sha !== pr.head.sha
  )
    return;
  await comment(client, n, "pr-checklist", body.join("\n"));
}
