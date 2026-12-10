# Repository automation

UnderRepoStand adapts the claim timers, contributor feedback, validation split and marked README gallery from [MeetOnMemory at c88eab1](https://github.com/imuniqueshiv/MeetOnMemory/tree/c88eab119425580a39a3bf06e6431d27f42c9b35/.github). Each handler runs from this repository. Tests use an in-memory GitHub API.

## Workflows and access

- **Repository validation** runs for PRs targeting main, weekly, and by manual dispatch. It uses a read-only token, installs from the lockfile, runs `validate:full` and smoke-tests the prefixed export. Configure **Validate starter** as a required status check if using branch protection.
- **Publish Pages** performs the same validation on main pushes and main dispatches, uploads the export and deploys to the Pages environment. The live smoke job runs only after deployment.
- **CodeQL** analyzes JavaScript and TypeScript on main pushes, weekly and on main dispatch. The job has contents read and security-events write access. Use advanced workflow setup for CodeQL if GitHub’s default setup is already enabled.
- **Contributor desk** processes issue lifecycle and comment events, PR target events, completed validation runs and an hourly reconciliation at minute 17 UTC. A manual reconciliation can preview an age policy. The job reads Actions and repository contents and writes issues and PRs. It checks out main, reads event JSON as data and executes only the trusted handlers. Fork PR builds run in the separate read-only workflow.
- **Repository maintenance** runs manually on main. Dry runs have read access. Applying labels grants issues write. Opening a gallery PR grants contents and pull-requests write. The gallery stays reviewable.

## Claims

Only a human's exact `/claim` or `/unclaim` comment acts as a command. Claim capacity is five open local issue assignments including manual work. A contributor issue author gets 24 hours from issue creation to claim it first. Maintainers with write, maintain or admin permission may override priority and release another person's assignments. The assignment sidebar supports manual reassignment.

The desk serializes mutations in a repository-wide queue, which also serializes the five-claim check across issues. It re-fetches target state and ignores commands superseded by later assignment or lifecycle events. Bot receipts identify the assignment event. Manual assignments, multiple assignees, closed issues, reopened issues with old assignments, and transferred issues fall outside automatic expiration. A manual unassign and reassign to the same person creates a new history entry. An assignee can release their bot claim. Maintainers release manual assignments.

The inactivity clock starts at bot assignment and advances with assignee issue comments or edits. A GitHub-linked open PR in this repository, including a draft, suspends expiration. Use a closing keyword or GitHub’s Development sidebar to link it. Closing a linked PR starts a fresh window. Each sweep sends the latest due 6-, 12- or 18-hour reminder once per activity window. The first sweep at or after 24 idle hours re-reads activity, links and assignment before release. Scheduled runs can be delayed by GitHub.

## Onboarding and PRs

Human authors without repository write access receive `woc-2027` on their issues and PRs. First-time contributors receive a guide link. Merged human PRs receive an acknowledgment. The bot maintains one checklist per PR and recognizes only its own bot-authored comment markers.

The checklist covers a description, local linked issue, assignment to the PR author, and the actual validation workflow for the current head. Drafts show progress. Ready PRs surface failed CI and requested-change reminders in the checklist. Completed workflow events refresh CI feedback. Hourly reconciliation picks up review decisions, issue assignment changes and missed updates. Real CI remains the merge signal.

**48-hour closure is opt-in.** The reference measures age from creation, including time spent active. Only open, non-draft PRs qualify. Run the Contributor desk on main with `stale_mode=dry-run` to log candidates, or `close` to apply it once. Set Actions repository variable `STALE_PR_MODE` to `dry-run` or `close` for scheduled sweeps. Remove it or set `off` to disable. The close path fetches the PR again and checks state, draft status, head SHA and last update. The dry run suppresses closure while ordinary checklist and claim maintenance continues.

## Labels and gallery

Choose **Actions → Repository maintenance**, select `labels` or `gallery` and leave **apply** clear for a preview. Select **apply** to initialize or reconcile the four project labels, or propose a README refresh. Applying an unchanged result is a no-op.

The gallery uses GitHub's public contributors list, excludes bot accounts, sorts by contribution count then login, and updates one marked README block. GitHub may cache contributor counts. For a gallery PR, enable **Settings → Actions → General → Workflow permissions → Allow GitHub Actions to create and approve pull requests**. The workflow opens the PR for human review.

Local dry runs use the same modules:

```sh
node .github/scripts/maintenance.mjs labels
node .github/scripts/maintenance.mjs gallery
npm run test:automation
```

Reads of public data can run anonymously. An optional local `GITHUB_TOKEN` raises the API limit. Adding `--apply` writes labels using that token or edits the local README for the gallery command. Application builds require no token.
