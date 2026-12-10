# Starter contribution roadmap

These proposals are ready for maintainer review. Suggested labels for each are `good first issue` and `woc-2027`.

- **Recognize a Python project name.** Read the literal project name under `[project]` in an existing pyproject.toml snapshot. Link the matched line, ignore unrelated tables, and test a missing name.
- **Recognize local development prerequisites.** Extract the Node engine range from a readable package.json. Attach its manifest link and test an absent or malformed engines field.
- **Expand workflow evidence.** Identify a literal single-line named step in a visible workflow. Preserve its line number and test that comments or multiline shell content do not become findings.
- **Add a second licensed fixture.** Choose a small public repository with a non-JavaScript manifest, pin a commit, preserve line positions, retain its license and verify its report without a network call.

A later milestone can trace TypeScript imports and Express route registrations. Richer Mermaid diagrams depend on verified edges, parser coverage, bounded traversal and tests for unresolved or dynamic calls.
