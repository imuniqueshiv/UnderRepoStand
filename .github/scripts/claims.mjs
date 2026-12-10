import {
  base,
  bot,
  hour,
  comment,
  currentIssue,
  human,
  linked,
  maintainer,
  ownComment,
} from "./github.mjs";
const commandPath = (n) => base + "/issues/" + n;
const lifecycle = new Set([
  "closed",
  "reopened",
  "transferred",
  "assigned",
  "unassigned",
]);
export function managed(issue, events) {
  if (issue.assignees.length !== 1) return null;
  const recent = events.filter((e) => lifecycle.has(e.event)).at(-1);
  return recent?.event === "assigned" &&
    recent.actor?.login === bot &&
    recent.actor.type === "Bot" &&
    recent.assignee?.login === issue.assignees[0].login
    ? recent
    : null;
}
export async function command(client, event, now = Date.now()) {
  const { issue: target, comment: trigger } = event;
  if (target?.pull_request || !human(trigger?.user)) return;
  const issue = await currentIssue(client, target.number);
  if (
    !issue ||
    issue.id !== target.id ||
    issue.pull_request ||
    issue.locked ||
    issue.state !== "open"
  )
    return;
  const n = issue.number,
    path = commandPath(n);
  const record = await client.api(base + "/issues/comments/" + trigger.id);
  if (
    record.issue_url !== "https://api.github.com" + path ||
    record.user.id !== trigger.user.id ||
    record.body !== trigger.body ||
    !human(record.user)
  )
    return;
  const cmd = record.body.trim(),
    actor = record.user.login;
  const comments = await client.pages(path + "/comments");
  const key = "command-" + record.id;
  if (ownComment(comments, key)) return;
  const say = (text) => comment(client, n, key, text, comments);
  if (!["/claim", "/unclaim"].includes(cmd)) {
    if (/\b(?:claim|assign me)\b/i.test(cmd))
      await comment(
        client,
        n,
        "guidance",
        "To request this issue, post `/claim` on its own. Release it with `/unclaim`.",
        comments,
      );
    return;
  }
  const events = await client.pages(path + "/events");
  // Reject late delivery after any intervening human assignment or lifecycle change.
  if (
    events.some(
      (e) =>
        lifecycle.has(e.event) &&
        Date.parse(e.created_at) >= Date.parse(record.created_at) &&
        (cmd === "/unclaim" || e.actor?.login !== bot),
    )
  )
    return;
  if (
    comments.some(
      (c) =>
        c.id > record.id &&
        human(c.user) &&
        ["/claim", "/unclaim"].includes(c.body.trim()) &&
        c.user.id === record.user.id,
    )
  )
    return;
  if (cmd === "/claim") {
    if (issue.assignees.length) {
      const assignment = managed(issue, events);
      if (
        assignment?.assignee.login === actor &&
        Date.parse(assignment.created_at) >= Date.parse(record.created_at)
      )
        return say(
          "Your claim is active.\n<!-- underrepostand:assignment-" +
            assignment.id +
            " -->",
        );
      return say(
        "This issue already has an assignee. Maintainers can change assignments in the sidebar.",
      );
    }
    if (
      events.some(
        (e) =>
          e.event === "unassigned" &&
          Date.parse(e.created_at) >= Date.parse(record.created_at),
      )
    )
      return;
    if (
      actor !== issue.user.login &&
      now - Date.parse(issue.created_at) < 24 * hour &&
      human(issue.user) &&
      !(await maintainer(client, issue.user.login)) &&
      !(await maintainer(client, actor))
    )
      return say(
        "The issue author has the first 24 hours to claim this issue.",
      );
    const active = await client.pages(
      base + "/issues?state=open&assignee=" + encodeURIComponent(actor),
    );
    if (active.filter((i) => !i.pull_request).length >= 5)
      return say(
        "You have five active assignments. Release or finish one before claiming another.",
      );
    const fresh = await currentIssue(client, n);
    if (
      !fresh ||
      fresh.id !== issue.id ||
      fresh.state !== "open" ||
      fresh.locked ||
      fresh.assignees.length
    )
      return;
    const assigned = await client.api(path + "/assignees", "POST", {
      assignees: [actor],
    });
    if (!assigned.assignees.some((a) => a.login === actor))
      return say(
        "GitHub could not assign you. Ask a maintainer to check issue access.",
      );
    const assignment = managed(assigned, await client.pages(path + "/events"));
    if (!assignment)
      throw new Error(
        "Assignment history has not caught up. Retry this delivery.",
      );
    await say(
      "@" +
        actor +
        ", this issue is yours. Post progress here or link an open PR. Use `/unclaim` to release it.\n<!-- underrepostand:assignment-" +
        assignment.id +
        " -->",
    );
  } else {
    const self = issue.assignees.find((a) => a.login === actor);
    if (
      (!self || !managed(issue, events)) &&
      !(await maintainer(client, actor))
    )
      return say(
        "Bot claims can be released by their assignee. Ask a maintainer to release a manual assignment or another person's claim.",
      );
    const names = self ? [actor] : issue.assignees.map((a) => a.login);
    if (!names.length) return say("This issue is already available.");
    const fresh = await currentIssue(client, n);
    if (
      !fresh ||
      fresh.id !== issue.id ||
      fresh.state !== "open" ||
      fresh.locked ||
      JSON.stringify(fresh.assignees.map((a) => a.login)) !==
        JSON.stringify(issue.assignees.map((a) => a.login))
    )
      return;
    await client.api(path + "/assignees", "DELETE", { assignees: names });
    await say("Assignment released. This issue is available to claim.");
  }
}
async function clock(client, n) {
  const issue = await currentIssue(client, n);
  if (
    !issue ||
    issue.pull_request ||
    issue.state !== "open" ||
    issue.locked ||
    issue.assignees.length !== 1
  )
    return;
  const path = commandPath(n),
    events = await client.pages(path + "/events");
  const assignment = managed(issue, events);
  if (!assignment) return;
  const prs = await linked(client, n, false);
  if (prs.some((pr) => pr.state === "OPEN")) return;
  const comments = await client.pages(path + "/comments");
  if (
    !comments.some(
      (c) =>
        c.user?.login === bot &&
        c.user.type === "Bot" &&
        /^<!-- underrepostand:command-\d+ -->\n/.test(c.body) &&
        c.body.endsWith(
          "<!-- underrepostand:assignment-" + assignment.id + " -->",
        ),
    )
  )
    return;
  const login = issue.assignees[0].login;
  const activity = Math.max(
    Date.parse(assignment.created_at),
    ...comments
      .filter((c) => c.user.login === login)
      .map((c) => Date.parse(c.updated_at)),
    ...prs.filter((p) => p.closedAt).map((p) => Date.parse(p.closedAt)),
  );
  return { activity, login, assignment: assignment.id, comments };
}
export async function expire(client, n, now = Date.now()) {
  const state = await clock(client, n);
  if (!state) return;
  const elapsed = (now - state.activity) / hour;
  if (elapsed < 6) return;
  if (elapsed >= 24) {
    const fresh = await clock(client, n);
    if (
      !fresh ||
      fresh.activity !== state.activity ||
      fresh.assignment !== state.assignment ||
      fresh.login !== state.login
    )
      return;
    await client.api(commandPath(n) + "/assignees", "DELETE", {
      assignees: [fresh.login],
    });
    await comment(
      client,
      n,
      "expired-" + fresh.assignment,
      "Released after 24 hours without assignee activity. Use `/claim` to pick this up.",
      fresh.comments,
    );
  } else {
    const threshold = Math.floor(elapsed / 6) * 6;
    await comment(
      client,
      n,
      "reminder-" + state.assignment + "-" + state.activity + "-" + threshold,
      "@" +
        state.login +
        ", your claim has been idle for " +
        threshold +
        " hours. Post progress or link your PR before the 24-hour release.",
      state.comments,
    );
  }
}
