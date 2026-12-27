# Contributing

1. Open an issue first for anything larger than a small fix, so the approach can be agreed.
2. Create a branch (infrastructure providers can push to this repository; everyone else forks it), and keep
   the change focused. `main` accepts changes only through pull requests with passing checks.
3. From the repository root, before you open a pull request:

   ```sh
   npm ci
   npm run verify
   ```

   Verification and CI fail on any React Doctor warning or error. Run `npm run lint:react` to check the frontend alone.

4. Describe what changed and why, and how you tested it. Screenshots help for UI changes.

Conventions are in [AGENTS.md](AGENTS.md) (they apply to people and coding agents alike). New wallet and chain
features use `@wharfkit/antelope`, not `eosjs` or `waxjs`.

Pull requests and pushes to `main` run [automated checks](.github/workflows/test.yml). Merging a change
does not deploy it. An admin [pushes a release tag](docs/RELEASING.md) (`vX.Y.Z`) to deploy the frontend
and publish the API image. Infrastructure providers then [upgrade one at a time](docs/DEPLOYMENT.md#upgrades).

## Browser regressions

After `npm ci`, run these commands from the repository root.

```sh
npx playwright install --only-shell chromium
npm run test:browser
```

Playwright runs the explorer and wallet journeys in desktop Chromium and an emulated
Pixel 7. To focus on the mobile wallet, run `npm run test:browser -- --project=mobile wallet`.
On Linux, add `--with-deps` to the install command if system libraries are missing.

The command type-checks the browser suite, builds the Vite app in `apps/web/cache/browser-build`
and serves it on `127.0.0.1:4179`. Leave that port free. The build ignores local environment
overrides and replaces WharfKit session, UI and wallet plugins with a test wallet that
can only decline transfers. Playwright intercepts provider HTTP and Socket.IO traffic.
No API server, wallet credentials, signing or broadcasting are involved.

The [Browser regression workflow](.github/workflows/browser.yml) runs on pull requests,
pushes to `main` and manual dispatch, independently of `npm run verify` and performance
budgets. Failed tests save screenshots and traces in `cache/browser-results`. CI keeps
them in the `browser-failures` artifact for seven days. Open a trace with
`npx playwright show-trace <path-to-trace.zip>`.

By contributing you agree that your contribution is licensed under the [MIT License](LICENSE).

## Homepage JavaScript budgets

`npm run verify` checks the web build with your local configuration. To reproduce
the Node 26 CI check from the repository root in a clean checkout, run

```sh
npm ci
cp apps/web/.env.mainnet.example apps/web/.env
npm run build --workspace=apps/web
npm run check:homepage
```

The copy sets the same mainnet defaults as the release build. Skip it to preserve an
existing local `.env`. Rebuild after source or configuration changes. The checker
reads `apps/web/build/index.html`, counts each local script, module preload and
transitive static import once, and gzips each file separately at level 6 using Node.
It excludes dynamic imports (including the homepage activity chart), inline code
and external URLs. Moving code needed on every homepage visit behind a dynamic
import can lower this number without reducing what visitors download. The check
runs without a browser, server or live network requests.

The mainnet builds on Node 26.15.0 each emitted one entry and no module preloads.

| Initial JavaScript | Before localization (`6c1c2c0`) | With localization | Limit in bytes |
| --- | ---: | ---: | ---: |
| Minified | 642,920 | 751,247 | 768,000 |
| Gzip | 207,539 | 242,937 | 250,000 |

The translation runtime and English catalog load with the app so the first
render and fallback messages work without another request. This adds 108,327
minified bytes and 35,398 gzip bytes. Other languages load on demand, and the
header selector stays out of the initial bundle while English is the only choice.
The limits retain roughly the same headroom for toolchain and feature changes
as before localization (about 17 KB minified and 7 KB gzipped).

If a limit fails, compare the listed assets with the base branch and look for
eager imports of route, wallet or chart code. For an intentional change, include
before and after totals and the reason in the PR, edit `budgets` in
[`scripts/check-homepage-js.mjs`](scripts/check-homepage-js.mjs), and update the
table and rationale here. Tighten the limits after substantial savings.
Run `node --test scripts/check-homepage-js.test.mjs` to exercise passing and
over-budget fixtures, then run `npm run verify`.
