# Deploy to GitHub Pages

The expected project address is [imuniqueshiv.github.io/UnderRepoStand](https://imuniqueshiv.github.io/UnderRepoStand/). The uppercase U, R and S are significant. A successful remote deployment and smoke job establish availability.

## First deployment

1. In the repository choose **Settings → Pages → Build and deployment → Source → GitHub Actions**.
2. Push the local `main` branch to `origin`. A later deployment can also be requested with **Actions → Publish Pages → Run workflow**, selecting `main`. Dispatch again if the first push preceded Pages setup.
3. Open the deployment URL from the `github-pages` environment. The post-deployment check requests the page and a JavaScript asset after the deploy job succeeds.

The build job sets `PAGES_BASE_PATH=/UnderRepoStand`, installs the lockfile, runs full validation and exercises the exported app in a browser. It then configures Pages and uploads only `out/`. The deployment job receives Pages write and OIDC token permissions.

## Preview the production prefix

```sh
npm ci
npm run build:pages
npm run smoke:pages
npm run preview
```

Open [the prefixed local preview](http://127.0.0.1:4173/UnderRepoStand/). The build helper sets the environment portably on Windows and Linux. The browser test starts its own temporary HTTP port and uses installed Chrome, Chromium, or Edge. For another installation set `CHROME_PATH` to the browser executable. The check validates HTML, a real JS asset, a mock-backed shared URL and refresh, mobile width, and a sample report without GitHub requests.

For root hosting run `npm run build` followed by `npm run preview -- --root`. Local development with `npm run dev` uses the root by default. Stop a preview with Ctrl+C.

## Troubleshooting

A blank page or missing chunks usually means a root build is being served at the project prefix. Rebuild with `npm run build:pages` and use the trailing slash. A Pages configuration failure calls for checking the source setting above and repository Actions permissions. Use the query on the homepage for shared reports, for example `/UnderRepoStand/?repo=octocat%2FHello-World`. GitHub’s anonymous API limits apply to live exploration. The offline sample remains available during a rate limit.
