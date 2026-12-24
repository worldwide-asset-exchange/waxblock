# Releasing WaxBlock

Only a release tag (`vX.Y.Z`) triggers the [deploy workflow](../.github/workflows/deploy.yml).
Even a frontend-only change requires a release tag. There is no manual deployment from `main`.

The workflow calls [Test](../.github/workflows/test.yml) on the tagged commit, then builds the frontend
for mainnet, testnet and localnet. Once all three builds pass, it deploys the configured Cloudflare
Pages sites (`waxblock.io`, `testnet.waxblock.io`, `local.waxblock.io`) through the `production` environment
and publishes the versioned API image to GHCR.

## Prepare the release

1. Check the latest release and choose the next version using [Semantic Versioning](https://semver.org).

   ```sh
   gh release list -R worldwide-asset-exchange/waxblock -L 1
   ```

2. Include the version update in a pull request to `main`. Set the root `package.json` and
   `package-lock.json` to `X.Y.Z` without the `v` prefix. The [build metadata](../scripts/build-info.mjs)
   reads the version from the root package. Pushing a tag alone leaves that version unchanged.
3. After the merge, confirm that **Test** passed for the exact commit on `main` you plan to tag.

## Publish the release

1. As an admin, fetch the latest `main` and compare its SHA with the passing run.

   ```sh
   git fetch origin main
   git rev-parse origin/main
   ```

2. If the SHAs match, replace `X.Y.Z` with the approved version and push the annotated tag.

   ```sh
   git tag -a vX.Y.Z origin/main -m "vX.Y.Z"
   git push origin vX.Y.Z
   ```

3. Wait for validation, the web builds, the configured Pages jobs and `api-image-ghcr` to pass. Open the
   deployed sites and check the change.
4. Copy the GHCR digest from the summary of the `api-image-ghcr` job
   (`ghcr.io/worldwide-asset-exchange/waxblock-api:vX.Y.Z@sha256:…`).
5. Create the GitHub release. Include the pinned image reference for Kubernetes deployments.
   Use the `v1.3.0` release as the template.

   ```sh
   gh release create vX.Y.Z -R worldwide-asset-exchange/waxblock --verify-tag --title vX.Y.Z --notes-file notes.md
   ```

6. Tell the providers that the release is out and when to upgrade. They upgrade one at a time
   ([DEPLOYMENT.md](DEPLOYMENT.md#upgrades)).

## When something fails

- **Never move, delete or re-push a release tag.** The API image for a tag is immutable: the `api-image-ghcr`
  job refuses to overwrite it. Fix the problem on `main` and release the next patch version.
- **Only the `pages` jobs failed** (for example a Cloudflare error): re-run the failed jobs of the same run.
- **The frontend in production is broken.** Merge a fix and release a new patch version. If you need the previous frontend
  back first, open the run of the previous good deployment and click **Re-run all jobs**. It rebuilds that
  commit and deploys it. In a tag run the `api-image-ghcr` job then fails because the image
  already exists; that is expected and changes nothing. (Re-running only the `pages` jobs works for 7 days
  only: after that the build artifact has expired.)
