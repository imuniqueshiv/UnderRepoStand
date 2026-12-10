# Architecture

## Request flow

The exported App Router page loads the React explorer from static assets. The browser validates an HTTPS github.com repository root or an owner/name pair from the share URL. It then requests metadata from the GitHub REST API, resolves the default branch with the commits endpoint, and reads the recursive Git tree using the tree SHA from that commit. Blob reads use object IDs from the tree, so branch movement cannot mix revisions.

The collector prioritizes a root README, contribution guides, root manifests, visible CI workflows, then nested manifests. It retains the first 5,000 tree entries. Up to ten eligible blobs are read with three concurrent requests and a 65,536-byte limit per file. The metadata, commit and tree add three requests to this budget. Symbolic links, unsupported file types, binary data and invalid UTF-8 are skipped. Notes record file limits, unreadable content, rate limits and tree truncation. The browser cancels outstanding reads when a scan is canceled or superseded.

## Evidence

A snapshot holds repository coordinates, commit, branch, metadata description, tree entries, source text and collection notes. The pure analyzer builds five arrays of findings. Each finding carries a path and optional one-based line number. Manifest fields read via JSON parsing receive a file link. Lines matched directly in README, CONTRIBUTING or workflow text receive a line anchor. GitHub’s description is live repository metadata. Its link opens the scanned revision’s root.

Source links use a validated slug, an exact SHA, and encoded path segments. Repository-controlled HTML and Markdown stay in React text nodes. Embedded links and images remain inert. The workflow reader extracts literal file lines and the manifest reader examines declarations. Inferring request handlers, imports, runtime service boundaries and execution order needs additional analysis.

## State and hosting

One client component owns form, loading, error and snapshot state. An abort controller prevents older responses from replacing a newer report. Query restoration runs after hydration and on browser history changes. Sharing a repo URL re-scans its current branch; individual source links remain pinned. The demo takes a local snapshot through the same analyzer and link builder.

Next.js exports the page to `out/`. Tailwind is compiled during the build. A build-time base path mounts assets under the exact GitHub project path. There are no application credentials, server routes or storage services.
