# UnderRepoStand

UnderRepoStand turns a public GitHub repository into a beginner’s field guide. Paste its HTTPS URL, choose **Explore**, and follow a finding to the file at the commit that produced it. A bundled MeetOnMemory sample demonstrates the same report without a GitHub request.

Expected deployment after the first successful Pages run: [UnderRepoStand on GitHub Pages](https://imuniqueshiv.github.io/UnderRepoStand/).

## Run locally

Use Node.js 26 LTS and npm. With nvm, select the major listed in `.nvmrc`.

```sh
npm ci
npm run dev
```

Open [the local explorer](http://localhost:3000/). Try `https://github.com/imuniqueshiv/MeetOnMemory` or choose **Open sample report**. Copy the address bar to share the report. For example, [this local shared URL](http://localhost:3000/?repo=imuniqueshiv%2FMeetOnMemory) resolves the current default branch on each visit. The [offline sample](http://localhost:3000/?demo=1) always uses the bundled revision. Once the app loads, exploring the sample works offline. Opening external source links requires a connection.

## What the report covers

- **Overview** shows the repository description and a README excerpt.
- **File Structure** lists up to 16 visible top-level files and directories.
- **Architecture and System Design** locates recognized manifests and reads declared JavaScript dependencies.
- **Workflow and Data Flow** shows visible GitHub Actions workflow files and literal step references.
- **Development and Contribution** extracts guidance and package scripts.

The browser resolves the default branch to a commit before reading the tree. Each scan retains up to 5,000 entries and reads up to ten UTF-8 text blobs of 64 KiB each, three at a time. GitHub may truncate large trees or limit anonymous requests. The report shows skipped files, partial evidence, and empty sections. Repository text renders as escaped excerpts. Commands in reports are for inspection.

## Project layout

- `src/app/` contains the static Next.js page, interactive explorer and styles.
- `src/lib/` contains URL validation, the bounded GitHub client, and evidence extraction.
- `src/fixtures/` contains the offline snapshot. Its [MIT notice](public/MeetOnMemory-LICENSE.txt) ships in the export.
- `tests/` exercises scanning and source links. `.github/tests/` covers community automation and workflow files.
- `scripts/` contains local preview, formatting, build and browser checks. `.github/scripts/` contains trusted GitHub automation.

## Contribute

Run `npm run validate` while working and `npm run validate:full` before submitting. Start with the [contributor guide](CONTRIBUTING.md), [roadmap](docs/ROADMAP.md), [code of conduct](CODE_OF_CONDUCT.md), or [private reporting instructions](SECURITY.md). Maintainers can consult the [architecture](docs/ARCHITECTURE.md), [deployment guide](docs/DEPLOYMENT.md), and [automation guide](docs/AUTOMATION.md).

## Contributors

<!-- underrepostand:contributors:start -->

Contributors will appear after the first contributions land.

<!-- underrepostand:contributors:end -->

## License

UnderRepoStand uses the [Apache License 2.0](LICENSE). The sample excerpts retain the copyright and MIT license of [MeetOnMemory at the fixture revision](https://github.com/imuniqueshiv/MeetOnMemory/tree/c88eab119425580a39a3bf06e6431d27f42c9b35).
