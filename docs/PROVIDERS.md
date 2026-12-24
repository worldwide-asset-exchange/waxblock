# Infrastructure providers

WaxBlock's API is served by several independent infrastructure providers. The WaxBlock frontend has the list
of provider hostnames and spreads requests across them in the browser: round robin from a random start, with
retry on the next provider when one fails ([ARCHITECTURE.md](ARCHITECTURE.md#multi-provider-model)).

## Providers

| Provider | Mainnet API origin | Testnet API origin | Status |
|---|---|---|---|
| EOS USA | `https://waxblock-api.eosusa.io` | `https://waxblock-testnet-api.eosusa.io` | live (mainnet, testnet) |
| EOSphere | `https://waxblock-api.eosphere.io` | `https://waxblock-testnet-api.eosphere.io` | live (mainnet, testnet) |
| EOS Sweden | `https://waxblock-api.waxsweden.org` | `https://waxblock-testnet-api.waxsweden.org` | live (mainnet, testnet) |

The maintainers update this table when a provider's origins pass the checks below and are added to the
frontend's endpoint list (`VITE_API_URL`).

## How browsers use your origin

| Setting | Value |
|---|---|
| Who connects | visitors' browsers, directly, from `https://waxblock.io` and `https://testnet.waxblock.io` |
| Requests | `GET /api/v1/*` (XHR, cross-origin) and WebSocket on `/socket/` |
| CORS | the API image sends `Access-Control-Allow-Origin: *`; your proxy must not remove it or block `OPTIONS` |
| Rotation | round robin across all providers from a random start; a failing provider is skipped for 30 s |
| Traffic you can expect | measured before the migration: ~45,000 API requests/day on mainnet, ~10,000 on testnet, split across providers |

## Checklist for a provider

1. Deploy the mainnet and testnet API as described in [DEPLOYMENT.md](DEPLOYMENT.md), at the release tag we
   give you.
2. Point the endpoints at your own WAX infrastructure where you can ([CONFIGURATION.md](CONFIGURATION.md)).
   Each endpoint variable takes a list of providers with failover, so your own node can come first and the
   recommended public providers after it ([CONFIGURATION.md](CONFIGURATION.md#provider-lists)).
3. Serve both on HTTPS with a public certificate for your own hostnames, with WebSocket on `/socket/`.
4. Keep both hostnames reachable from the public internet: browsers connect directly. A WAF or bot protection
   must not challenge or block browser XHR or WebSocket requests to `/api/` and `/socket/`.
5. Check from outside:

   ```sh
   curl -s https://waxblock-api.<your-domain>/api/v1/health          # expect 200 and "network":"mainnet"
   curl -s https://waxblock-testnet-api.<your-domain>/api/v1/health  # expect 200 and "network":"testnet"
   curl -s https://waxblock-api.<your-domain>/api/v1/tokens/stats    # expect a WAX price
   ```

6. Send us the **handover information** below.

## Handover information (send to the WaxBlock maintainers)

```text
Provider name:
Mainnet API hostname:               https://
Testnet API hostname:               https://
Image version deployed:             v
Region / data centre:
WAX endpoints used (own / public):
Origin IP ranges (for our records):
GitHub usernames (for the provider team):
Technical contact (name, email, Telegram):
Escalation contact (24/7, if any):
Planned maintenance window:
```

## GitHub access

Each provider has a team in the `worldwide-asset-exchange` organization with **write** access to this
repository. Everyone else has read access.

- You can push branches and open pull requests in this repository. You do not need a fork.
- `main` is protected. Every change needs a pull request and passing checks.
- Only admins can create `v*` tags. A tag is a release: it deploys the frontend and publishes the API
  image. Providers cannot create releases or deploy to production ([RELEASING.md](RELEASING.md)).
- Deployment credentials are environment secrets that only `main` and `v*` tags can read. A workflow on your
  branch has no access to them.
- Ask the maintainers for a release when your change is merged.

## Operating rules

- Run the version we announce. Follow the [upgrade instructions](DEPLOYMENT.md#upgrades) when asked,
  one provider at a time.
- Tell us before planned maintenance. Cloudflare drains traffic automatically when your health check fails,
  but planned work should not overlap with another provider's.
- Run only released images. Change the code through pull requests to this repository, never by patching
  your deployment. Report problems as GitHub issues or to the maintainers.
- Keep your origin reachable only through Cloudflare.
- Security issues: see [SECURITY.md](../SECURITY.md).
