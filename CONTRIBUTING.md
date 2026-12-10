# Contributing to UnderRepoStand

## Pick an issue

Read the [roadmap](docs/ROADMAP.md) or look for [good first issues](https://github.com/imuniqueshiv/UnderRepoStand/labels/good%20first%20issue). Describe your proposed change on its issue. On contributor-opened issues the author has the first 24 hours to claim it. Post `/claim` on a line by itself. Each contributor can hold five open issue assignments.

Wait for the assignment, post progress on the issue, then open a PR with `Closes #123` in its description. A linked open PR, including a draft, keeps a bot claim active. Otherwise the bot reminds you after 6, 12 and 18 idle hours and releases the issue at 24. Release a bot claim early with `/unclaim`. Maintainers can assign work manually or override assignments. Manual assignments have no inactivity deadline.

## Set up a working copy

1. Fork the repository on GitHub, then clone your fork.
2. Enter the cloned directory and install Node.js 26 LTS. Check with `node --version`. On nvm for Unix run `nvm install` and `nvm use`. On nvm-windows use `nvm install 26` and `nvm use 26`.
3. Run `npm ci`, then `npm run dev`. Open [localhost:3000](http://localhost:3000/) and try the sample.
4. Create a branch with a descriptive name, for example `git switch -c feature/readme-headings`.

## Edit and check

- `npm run format` formats the project. `npm run format:check` checks the whole tree.
- `npm run format:check:changed` compares the working tree with the merge base of `origin/main`, including untracked files. Without that base it uses the parent commit. If neither is available in an initial or shallow checkout, it checks the whole project.
- `npm run lint` and `npm run typecheck` check source rules and TypeScript.
- `npm test` runs the app and automation tests. `npm run test:watch` watches both suites and `npm run test:automation` runs the GitHub suite.
- `npm run validate` combines changed-file formatting, linting, typing and tests. `npm run validate:full` checks all formatting and also builds the static export. For the deployment-specific browser check, follow the [Pages preview instructions](docs/DEPLOYMENT.md).

## Add an analyzer or fixture

Keep network collection in `src/lib/repository.ts` and evidence extraction in `src/lib/analyze.ts`. Add an input file kind to the priority list only when a finding consumes it. Return the source path, finding text, and a one-based line number for evidence matched directly in the input. Add a small fixture or mocked API response and an assertion for the empty or malformed case. A new offline fixture needs the repository coordinates, exact commit, tree entries, original line positions, and any required license notice.

## Open a pull request

Commit the focused change, push your branch to your fork, and open a PR against `main`. Link the issue, explain the behavior change, list verification results, and include screenshots for interface changes. Drafts are welcome. Address reviewer comments and use the real **Validate starter** check to verify the latest revision. Project participants follow the [code of conduct](CODE_OF_CONDUCT.md).
