# Releasing WaxBlock

An admin releases WaxBlock by pushing a `vX.Y.Z` tag. The `deploy` workflow runs the same validation as
the `Test` workflow on the tagged commit. Once validation passes, it deploys the configured Cloudflare
Pages sites (`waxblock.io`, `testnet.waxblock.io`, `local.waxblock.io`) through the `production` environment
and publishes the versioned API image to GHCR.

## Before you start

1. The change is merged to `main` through a pull request.
2. The `Test` workflow for that push to `main` passed.

## Release

1. Choose the version with [Semantic Versioning](https://semver.org): a new feature is a minor version, a fix
   is a patch version. Check the latest release first:

   ```sh
   gh release list -R worldwide-asset-exchange/waxblock -L 1
   ```

2. Create an annotated tag on the latest `main` and push it:

   ```sh
   git checkout main && git pull --ff-only
   git tag -a vX.Y.Z -m "vX.Y.Z"
   git push origin vX.Y.Z
   ```

3. Wait for validation, the web builds, the configured Pages jobs and `api-image-ghcr` to pass. Open the
   deployed sites and check the change.
4. Copy the GHCR digest from the summary of the `api-image-ghcr` job
   (`ghcr.io/worldwide-asset-exchange/waxblock-api:vX.Y.Z@sha256:…`).
5. Create the GitHub release. The notes must contain the pinned image reference, because providers deploy
   by digest. Use the `v1.3.0` release as the template:

   ```sh
   gh release create vX.Y.Z -R worldwide-asset-exchange/waxblock --verify-tag --title vX.Y.Z --notes-file notes.md
   ```

6. Tell the providers that the release is out and when to upgrade. They upgrade one at a time
   ([DEPLOYMENT.md](DEPLOYMENT.md#upgrades)).

## When something fails

- **Never move, delete or re-push a release tag.** The API image for a tag is immutable: the `api-image-ghcr`
  job refuses to overwrite it. Fix the problem on `main` and release the next patch version.
- **Only the `pages` jobs failed** (for example a Cloudflare error): re-run the failed jobs of the same run.
- **The frontend in production is broken:** merge a fix and deploy it. If you need the previous frontend
  back first, open the run of the previous good deployment and click **Re-run all jobs**. It rebuilds that
  commit and deploys it. In a tag run the `api-image-ghcr` job then fails because the image
  already exists; that is expected and changes nothing. (Re-running only the `pages` jobs works for 7 days
  only: after that the build artifact has expired.)
