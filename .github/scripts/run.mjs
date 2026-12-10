import { readFile } from "node:fs/promises";
import { pathToFileURL } from "node:url";
import { apiClient, base, slug, comment, currentIssue } from "./github.mjs";
import { command, expire } from "./claims.mjs";
import { onboard, pull } from "./pulls.mjs";
export async function handle(client, name, event, mode = "off") {
  if (event.repository?.full_name !== slug) return;
  if (name === "issue_comment" && event.action === "created")
    return command(client, event);
  if (name === "issues") {
    if (event.action === "transferred") return;
    const i = await currentIssue(client, event.issue.number);
    if (!i || i.id !== event.issue.id || i.state !== "open" || i.locked) return;
    if (event.action === "opened") {
      await onboard(client, i);
      await comment(
        client,
        i.number,
        "claim-guide",
        "To work on this issue, comment `/claim`. Contributor authors have a 24-hour head start. Use `/unclaim` to release it.",
      );
    }
    if (
      event.action === "assigned" &&
      event.assignee &&
      i.assignees.some((a) => a.id === event.assignee.id)
    )
      await comment(
        client,
        i.number,
        "assignment",
        "Assigned to @" +
          event.assignee.login +
          ". Post progress here and link your PR with a closing keyword.",
      );
    return;
  }
  if (name === "pull_request_target") {
    const p = event.pull_request;
    if (p.base?.repo.full_name !== slug) return;
    if (event.action === "opened") {
      const i = await currentIssue(client, p.number);
      if (i?.pull_request && i.state === "open") await onboard(client, i);
    }
    return pull(client, p.number, { expectedId: p.id });
  }
  if (name === "workflow_run") {
    const run = event.workflow_run;
    if (
      run.repository?.full_name !== slug ||
      run.event !== "pull_request" ||
      run.path !== ".github/workflows/ci.yml"
    )
      return;
    const prs = await client.pages(base + "/pulls?state=open");
    for (const pr of prs.filter(
      (p) =>
        p.head.sha === run.head_sha &&
        p.head.repo?.id === run.head_repository?.id,
    ))
      await pull(client, pr.number, { expectedId: pr.id });
    return;
  }
  if (name === "schedule" || name === "workflow_dispatch") {
    const issues = await client.pages(base + "/issues?state=open");
    for (const i of issues) {
      if (i.pull_request) await pull(client, i.number, { mode });
      else if (i.assignees.length) await expire(client, i.number);
    }
  }
}
if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(process.argv[1]).href
) {
  const event = JSON.parse(
    await readFile(process.env.GITHUB_EVENT_PATH, "utf8"),
  );
  if (process.env.GITHUB_EVENT_NAME === "schedule" && !event.repository)
    event.repository = { full_name: process.env.GITHUB_REPOSITORY };
  if (process.env.GITHUB_REPOSITORY === slug)
    await handle(
      apiClient(),
      process.env.GITHUB_EVENT_NAME,
      event,
      process.env.STALE_PR_MODE,
    );
}
