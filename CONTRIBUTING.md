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
