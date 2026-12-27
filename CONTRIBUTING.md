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

At `90fb34d`, the mainnet build on Node 26.15.0 emitted one entry and no module preloads.

| Initial JavaScript | Measured bytes | Limit in bytes |
| --- | ---: | ---: |
| Minified | 636,228 | 660,000 |
| Gzip | 205,056 | 215,000 |

The two limits guard how much code the browser must parse and how much it
downloads. The 3.7% and 4.8% margins allow small feature and toolchain changes.
Before the route and search changes in #34, the same check on `09fdde4` measured
382,134 gzip bytes. The gzip limit preserves over 94% of those savings.

If a limit fails, compare the listed assets with the base branch and look for
eager imports of route, wallet or chart code. For an intentional change, include
before and after totals and the reason in the PR, edit `budgets` in
[`scripts/check-homepage-js.mjs`](scripts/check-homepage-js.mjs), and update the
table and rationale here. Tighten the limits after substantial savings.
Run `node --test scripts/check-homepage-js.test.mjs` to exercise passing and
over-budget fixtures, then run `npm run verify`.
