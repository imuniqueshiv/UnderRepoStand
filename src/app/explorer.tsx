"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import fixture from "../fixtures/sample.json";
import {
  parseSlug,
  parseUrl,
  scan,
  source,
  type Snapshot,
} from "../lib/repository";
import { analyze, sections, empty } from "../lib/analyze";

const project = "https://github.com/imuniqueshiv/UnderRepoStand";
const sample = fixture as Snapshot;
const icons = {
  branch:
    "M6 4v13m0-5c7 0 12-1 12-8 M8 4a2 2 0 1 1-4 0 2 2 0 0 1 4 0m12 0a2 2 0 1 1-4 0 2 2 0 0 1 4 0M8 19a2 2 0 1 1-4 0 2 2 0 0 1 4 0",
  book: "M3 5c3-1 6 0 9 2 3-2 6-3 9-2v13c-3-1-6 0-9 2-3-2-6-3-9-2z M12 7v13",
  folder: "M3 6h6l2 3h10v10H3z",
  file: "M6 3h8l4 4v14H6z M14 3v5h4",
  arrow: "M4 12h15m-6-6 6 6-6 6",
  external: "M6 18 18 6M7 6h11v11",
  layers: "m12 3 9 5-9 5-9-5z M3 12l9 5 9-5 M3 16l9 5 9-5",
  route: "M4 6h11a3 3 0 0 1 0 6H8a3 3 0 0 0 0 6h12m-3-3 3 3-3 3",
  code: "m8 7-5 5 5 5m8-10 5 5-5 5m-3-13-3 16",
  link: "m9 15 6-6m-6 1-2 2a3 3 0 0 0 4 5l3-3m-4-4 3-3a3 3 0 1 1 4 4l-2 2",
} as const;
function Icon({ name }: { name: keyof typeof icons }) {
  return (
    <svg
      aria-hidden="true"
      width="20"
      height="20"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.65"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d={icons[name]} />
    </svg>
  );
}
const guideIcons = ["book", "folder", "layers", "route", "code"] as const;
const descriptions = [
  "Project purpose and README highlights",
  "Top-level directories and files",
  "Manifests and declared dependencies",
  "Visible automation and workflow steps",
  "Contribution guides and local commands",
];

export default function Explorer() {
  const [input, setInput] = useState("");
  const [report, setReport] = useState<Snapshot | null>(null);
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const current = useRef<AbortController | null>(null);
  const start = useCallback(
    async (value: string, demo = false, update = true) => {
      current.current?.abort();
      const controller = new AbortController();
      current.current = controller;
      setBusy(true);
      setMessage("");
      setReport(null);
      try {
        const repo = demo ? sample.repo : parseUrl(value);
        setInput(demo ? "" : value);
        if (update) {
          const url = new URL(location.href);
          url.search = "";
          url.hash = "";
          url.searchParams.set(
            demo ? "demo" : "repo",
            demo ? "1" : repo.owner + "/" + repo.name,
          );
          history.pushState(null, "", url);
        }
        const data = demo ? sample : await scan(repo, controller.signal);
        if (!controller.signal.aborted) setReport(data);
      } catch (e) {
        if (!controller.signal.aborted)
          setMessage(
            e instanceof Error
              ? e.message
              : "Unable to reach GitHub. Check your connection.",
          );
      } finally {
        if (!controller.signal.aborted) setBusy(false);
      }
    },
    [],
  );
  useEffect(() => {
    function restore() {
      current.current?.abort();
      setBusy(false);
      setMessage("");
      setReport(null);
      setInput("");
      const query = new URLSearchParams(location.search);
      if (query.get("demo") === "1") void start("", true, false);
      else if (query.has("repo")) {
        try {
          const r = parseSlug(query.get("repo")!);
          void start(
            "https://github.com/" + r.owner + "/" + r.name,
            false,
            false,
          );
        } catch {
          setMessage("This shared URL has an invalid repository name.");
        }
      }
    }
    restore();
    window.addEventListener("popstate", restore);
    return () => {
      current.current?.abort();
      window.removeEventListener("popstate", restore);
    };
  }, [start]);
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    if (report) heading.current?.focus();
  }, [report]);
  const findings = report ? analyze(report) : [];
  const fileCount = report ? Object.keys(report.files).length : 0;
  return (
    <>
      <a className="skip" href="#explore">
        Skip to explorer
      </a>
      <header>
        <div className="shell nav">
          <a className="brand" href="./">
            <span className="brandmark">
              <Icon name="branch" />
            </span>
            UnderRepoStand
          </a>
          <a className="gh" href={project}>
            GitHub <Icon name="external" />
          </a>
        </div>
      </header>
      <main id="explore" className="shell">
        <div className="workspace">
          <section className="intro">
            <p className="eyebrow">
              <span className="dot" />
              Repository explorer
            </p>
            <h1>
              Get to know
              <br />a <em>repository.</em>
            </h1>
            <p className="lede">
              Turn a public GitHub repository into a field guide. Explore the
              structure, follow the evidence, and find your first contribution.
            </p>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                void start(input);
              }}
            >
              <label htmlFor="repo">GitHub repository URL</label>
              <div className="entry">
                <Icon name="link" />
                <input
                  id="repo"
                  type="text"
                  inputMode="url"
                  autoCapitalize="none"
                  spellCheck={false}
                  autoComplete="url"
                  value={input}
                  onChange={(e) => setInput(e.target.value)}
                  placeholder="https://github.com/owner/repository"
                  required
                />
                <button disabled={busy} className="primary">
                  {busy ? "Exploring…" : "Explore"} <Icon name="arrow" />
                </button>
              </div>
            </form>
            <div role="status" aria-live="polite">
              {busy && (
                <p className="feedback">
                  Reading repository evidence…{" "}
                  <button
                    onClick={() => {
                      current.current?.abort();
                      setBusy(false);
                      setMessage("Scan canceled.");
                    }}
                  >
                    Cancel
                  </button>
                </p>
              )}
              {message && <p className="feedback">{message}</p>}
            </div>
          </section>
          <aside className="sample">
            <div className="samplehead">
              <span className="eyebrow">Offline sample</span>
              <Icon name="branch" />
            </div>
            <h2>MeetOnMemory</h2>
            <div className="tree" aria-label="Example files">
              <div>
                <Icon name="folder" />
                client/
              </div>
              <div>
                <Icon name="folder" />
                server/
              </div>
              <div>
                <Icon name="file" />
                README.md
              </div>
              <div>
                <Icon name="file" />
                package.json
              </div>
            </div>
            <button className="samplebtn" onClick={() => void start("", true)}>
              Open sample report <Icon name="arrow" />
            </button>
          </aside>
        </div>
        {report ? (
          <section className="report" aria-label="Repository report">
            <p className="eyebrow">
              <span className="dot" />
              {report.demo ? "Offline sample report" : "Repository report"}
            </p>
            <h2 ref={heading} tabIndex={-1}>
              {report.repo.owner}
              <span> / </span>
              {report.repo.name}
            </h2>
            <div className="meta">
              {report.branch} ·{" "}
              <a href={source(report.repo, report.commit)}>
                {report.commit.slice(0, 8)}
              </a>{" "}
              · {fileCount} evidence {fileCount === 1 ? "file" : "files"}
              {report.demo && (
                <>
                  {" "}
                  · <a href="./MeetOnMemory-LICENSE.txt">Sample license</a>
                </>
              )}
            </div>
            {report.notes.map((n) => (
              <p className="note" key={n}>
                {n}
              </p>
            ))}
            <div className="results">
              {sections.map((title, i) => (
                <article key={title}>
                  <h3>
                    <Icon name={guideIcons[i]} />
                    {title}
                  </h3>
                  {findings[i].length ? (
                    <ul>
                      {findings[i].map((f, j) => (
                        <li key={j}>
                          {f.text}{" "}
                          <a
                            href={source(
                              report.repo,
                              report.commit,
                              f.path,
                              f.line,
                              f.directory,
                            )}
                          >
                            {f.path || "Repository tree"}
                            {f.line ? "#L" + f.line : ""} ↗
                          </a>
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <p>{empty[i]}</p>
                  )}
                </article>
              ))}
            </div>
          </section>
        ) : (
          <section className="guide">
            <h2>Inside the field guide</h2>
            <div className="cards">
              {sections.map((title, i) => (
                <div className="card" key={title}>
                  <span className="iconbox">
                    <Icon name={guideIcons[i]} />
                  </span>
                  <h3>{title}</h3>
                  <p>{descriptions[i]}</p>
                </div>
              ))}
            </div>
          </section>
        )}
      </main>
      <footer>
        <div className="shell foot">
          <span>UnderRepoStand</span>
          <a href={project + "/blob/main/CONTRIBUTING.md"}>Contributing ↗</a>
        </div>
      </footer>
    </>
  );
}
