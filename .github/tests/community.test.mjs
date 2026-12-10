import test from "node:test";
import assert from "node:assert/strict";
import {
  base,
  bot,
  slug,
  hour,
  marker,
  ownComment,
} from "../scripts/github.mjs";
import { command, expire } from "../scripts/claims.mjs";
import { handle } from "../scripts/run.mjs";
import { pull, onboard } from "../scripts/pulls.mjs";
import { gallery, labels } from "../scripts/maintenance.mjs";
const robot = { login: bot, type: "Bot" },
  user = { id: 5, login: "octo", type: "User" };
const now = Date.UTC(2026, 10, 25),
  at = (h) => new Date(now + h * hour).toISOString();
function setup() {
  const i = {
    id: 20,
    number: 2,
    repository_url: "https://api.github.com" + base,
    state: "open",
    user,
    labels: [],
    assignees: [],
    created_at: at(-48),
  };
  const path = base + "/issues/2";
  const cmd = {
    id: 10,
    user,
    created_at: at(-30),
    updated_at: at(-30),
    body: "/claim",
    issue_url: "https://api.github.com" + path,
  };
  const events = [],
    comments = [cmd],
    writes = [],
    prs = [],
    active = [],
    maintainers = new Set();
  const client = {
    async api(p, method = "GET", body) {
      if (method === "GET") {
        if (p === path) return structuredClone(i);
        if (p.includes("&creator=")) return [structuredClone(i)];
        if (p.startsWith(base + "/issues/comments/"))
          return comments.find((c) => c.id === Number(p.split("/").at(-1)));
        if (p.includes("/permission"))
          return {
            permission: maintainers.has(p.split("/").at(-2)) ? "write" : "read",
          };
      } else {
        writes.push([method, p, body]);
        if (p === path + "/assignees") {
          i.assignees = method === "POST" ? [user] : [];
          events.push({
            event: method === "POST" ? "assigned" : "unassigned",
            id: events.length + 1,
            actor: robot,
            assignee: user,
            created_at: at(-25),
          });
          return structuredClone(i);
        }
        if (p === path + "/comments") {
          comments.push({
            id: 100 + comments.length,
            user: robot,
            body: body.body,
            updated_at: at(0),
          });
          return {};
        }
        if (p.includes("/issues/comments/")) {
          comments.find((c) => c.id === Number(p.split("/").at(-1))).body =
            body.body;
          return {};
        }
        if (p.endsWith("/labels")) {
          i.labels.push({ name: "woc-2027" });
          return {};
        }
      }
      throw Error(p);
    },
    async pages(p) {
      if (p.endsWith("/events")) return events;
      if (p.endsWith("/comments")) return comments;
      if (p.includes("assignee=")) return active;
      throw Error(p);
    },
    async graph() {
      return {
        repository: {
          issue: {
            closedByPullRequestsReferences: {
              nodes: prs,
              pageInfo: { hasNextPage: false },
            },
          },
        },
      };
    },
  };
  return {
    client,
    i,
    cmd,
    events,
    comments,
    writes,
    prs,
    active,
    maintainers,
    event: { issue: i, comment: cmd },
  };
}
test("exact claim, duplicate delivery, competing claim and release", async () => {
  const f = setup();
  f.cmd.body = "/claim extra";
  await command(f.client, f.event, now);
  assert.equal(f.i.assignees.length, 0);
  f.cmd.body = "/claim";
  await command(f.client, f.event, now);
  await command(f.client, f.event, now);
  assert.equal(f.events.length, 1);
  const other = { ...f.cmd, id: 11, user: { ...user, id: 6, login: "other" } };
  f.comments.push(other);
  await command(f.client, { issue: f.i, comment: other }, now);
  assert.equal(f.events.length, 1);
  const release = { ...f.cmd, id: 12, body: "/unclaim", created_at: at(-1) };
  f.comments.push(release);
  await command(f.client, { issue: f.i, comment: release }, now);
  assert.equal(f.i.assignees.length, 0);
  await command(f.client, f.event, now);
  assert.equal(f.events.length, 2);
});
test("author priority, permission override, active assignment limit", async () => {
  const f = setup();
  f.i.user = { ...user, login: "author" };
  f.i.created_at = at(-1);
  await command(f.client, f.event, now);
  assert.equal(f.events.length, 0);
  assert.match(f.comments.at(-1).body, /first 24/);
  const override = { ...f.cmd, id: 11 };
  f.comments.push(override);
  f.maintainers.add(user.login);
  await command(f.client, { issue: f.i, comment: override }, now);
  assert.equal(f.events.length, 1);
  const full = setup();
  full.active.push(...Array(5).fill({}));
  await command(full.client, full.event, now);
  assert.match(full.comments.at(-1).body, /five/);
});
test("manual assignment only releases with maintainer permission", async () => {
  const f = setup();
  f.cmd.body = "/unclaim";
  f.i.assignees = [user];
  await command(f.client, f.event, now);
  assert.equal(f.i.assignees.length, 1);
  f.maintainers.add(user.login);
  const cmd = { ...f.cmd, id: 12 };
  f.comments.push(cmd);
  await command(f.client, { issue: f.i, comment: cmd }, now);
  assert.equal(f.i.assignees.length, 0);
});
test("6/12/18 reminders are idempotent; activity and linked drafts protect claims", async () => {
  const f = setup();
  await command(f.client, f.event, now);
  for (const h of [6, 12, 18]) {
    await expire(f.client, 2, Date.parse(at(-25 + h)));
    await expire(f.client, 2, Date.parse(at(-25 + h)));
  }
  assert.equal(
    f.comments.filter((c) => c.body.includes("hours. Post")).length,
    3,
  );
  f.prs.push({
    state: "OPEN",
    repository: { nameWithOwner: slug },
    isDraft: true,
  });
  await expire(f.client, 2, now);
  assert.equal(f.i.assignees.length, 1);
  f.prs[0] = {
    state: "CLOSED",
    closedAt: at(-1),
    repository: { nameWithOwner: slug },
  };
  await expire(f.client, 2, now);
  assert.equal(f.i.assignees.length, 1);
  f.prs.length = 0;
  f.comments.push({ ...f.cmd, id: 17, body: "Progress", updated_at: at(-1) });
  await expire(f.client, 2, now);
  assert.equal(f.i.assignees.length, 1);
  await expire(f.client, 2, now + 24 * hour);
  assert.equal(f.i.assignees.length, 0);
});
test("human reassignment and reopened claims never expire", async () => {
  for (const event of [
    "assigned",
    "reopened",
    "transferred",
    "unassigned",
    "closed",
  ]) {
    const f = setup();
    await command(f.client, f.event, now);
    f.events.push({ event, actor: user, assignee: user });
    await expire(f.client, 2, now);
    assert.equal(f.i.assignees.length, 1);
  }
});
test("fresh expiry recheck sees a concurrent manual override", async () => {
  const f = setup();
  await command(f.client, f.event, now);
  const pages = f.client.pages;
  let reads = 0;
  f.client.pages = async (p) => {
    if (p.endsWith("/events") && ++reads === 2)
      f.events.push({ event: "assigned", actor: user, assignee: user });
    return pages(p);
  };
  await expire(f.client, 2, now);
  assert.equal(f.i.assignees.length, 1);
});
test("bot markers and repository guards", async () => {
  assert.ok(
    !ownComment([{ user, body: marker("welcome") + "\nhello" }], "welcome"),
  );
  const f = setup();
  await handle(f.client, "issue_comment", {
    ...f.event,
    action: "created",
    repository: { full_name: slug + "2" },
  });
  assert.equal(f.writes.length, 0);
});
test("labels and welcome are idempotent", async () => {
  const f = setup();
  f.i.author_association = "FIRST_TIME_CONTRIBUTOR";
  await onboard(f.client, f.i);
  await onboard(f.client, f.i);
  assert.equal(f.writes.length, 2);
});
function prSetup() {
  const f = setup(),
    pr = {
      id: 42,
      state: "open",
      created_at: at(-50),
      updated_at: at(-1),
      base: { repo: { full_name: slug } },
      head: { sha: "a".repeat(40), ref: "feature", repo: { id: 5 } },
      user,
      body: "Describe a real improvement",
      draft: false,
    };
  const api = f.client.api,
    pages = f.client.pages;
  f.client.api = async (p, m, b) => {
    if (p === base + "/pulls/2") {
      if (m === "PATCH") {
        pr.state = b.state;
        f.writes.push([m, p, b]);
      }
      return structuredClone(pr);
    }
    return api(p, m, b);
  };
  f.client.pages = async (p) =>
    p.includes("/actions/workflows/")
      ? [
          {
            head_repository: { id: 5 },
            head_branch: "feature",
            pull_requests: [{ number: 2 }],
            conclusion: "failure",
          },
        ]
      : pages(p);
  f.client.graph = async (q) => ({
    repository: {
      pullRequest: q.includes("reviewDecision")
        ? { reviewDecision: "CHANGES_REQUESTED" }
        : {
            closingIssuesReferences: {
              nodes: [{ number: 2, repository: { nameWithOwner: slug } }],
              pageInfo: { hasNextPage: false },
            },
          },
    },
  });
  return { ...f, pr };
}
test("one PR checklist follows CI and reviews, respects draft status and acknowledges merges", async () => {
  const f = prSetup();
  await pull(f.client, 2);
  await pull(f.client, 2);
  let c = ownComment(f.comments, "pr-checklist");
  assert.match(c.body, /failed validation/);
  assert.match(c.body, /reviewer requested/);
  assert.equal(f.writes.length, 1);
  f.pr.draft = true;
  await pull(f.client, 2);
  c = ownComment(f.comments, "pr-checklist");
  assert.doesNotMatch(c.body, /reviewer requested/);
  assert.equal(f.comments.length, 2);
  f.pr.state = "closed";
  f.pr.merged = true;
  await pull(f.client, 2);
  assert.ok(ownComment(f.comments, "merged"));
});
test("age policy requires opt-in, dry run preserves PR, fresh draft prevents closure", async () => {
  const f = prSetup();
  for (const mode of ["off", "dry-run"]) {
    await pull(f.client, 2, { mode, now });
    assert.equal(f.pr.state, "open");
  }
  const api = f.client.api;
  let reads = 0;
  f.client.api = async (p, m, b) => {
    if (p === base + "/pulls/2" && ++reads === 2) f.pr.draft = true;
    return api(p, m, b);
  };
  await pull(f.client, 2, { mode: "close", now });
  assert.equal(f.pr.state, "open");
  f.pr.draft = false;
  await pull(f.client, 2, { mode: "close", now });
  assert.equal(f.pr.state, "closed");
});
test("gallery preserves surrounding bytes, rejects duplicate markers and skips bots", () => {
  const text =
    "Intro\n<!-- underrepostand:contributors:start -->\nold\n<!-- underrepostand:contributors:end -->\nTail\n";
  const result = gallery(text, [{ ...user, contributions: 2 }, robot]);
  assert.match(result, /^Intro\n/);
  assert.ok(result.endsWith("Tail\n"));
  assert.ok(result.includes("github.com/octo"));
  assert.doesNotMatch(result, /actions/);
  assert.equal(gallery(result, [{ ...user, contributions: 2 }]), result);
  assert.throws(() => gallery(text + text, []));
});
test("label preview is read-only and setup converges", async () => {
  const list = [];
  const client = {
    pages: async () => list,
    api: async (p, m, body) => list.push(body),
  };
  await labels(client, false);
  assert.equal(list.length, 0);
  await labels(client, true);
  await labels(client, true);
  assert.equal(list.length, 4);
});
