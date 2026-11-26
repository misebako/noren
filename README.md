# Noren — Edge Reseller Store for Misebako

Lightweight Cloudflare Workers storefront template for **Misebako** reseller stores (**分销店**), built on [vinext](https://github.com/cloudflare/vinext), React 19, Mantine 9, [`@misebako/sdk`](https://github.com/misebako/sdk), and [`@misebako/ui`](https://github.com/misebako/ui).

## Environment Variables / Secrets

- `UPSTREAM_ORIGIN`: Origin of the upstream Misebako main store (e.g. `https://store.example.com`).
- `MIS_API_KEY`: Reseller store edge API key bound in Misebako `/workspace/resellers` (`reseller:serve`).
- `MIS_WEBHOOK_SECRET` *(optional)*: HMAC secret for instant `/_noren/revalidate` cache purges (also synced automatically via `X-Reseller-Webhook-Key`).

For instant cache purges, publish the DNS TXT record shown in the reseller workspace: `_misebako.<store-hostname>` with the value `misebako-reseller=<store-id>`. The main store checks the record before each push and connects only to a verified public IPv4 address over HTTPS. A missing record, IPv6-only host, or failed DNS check disables the push, not the storefront's normal cache refresh. Never put the webhook secret or API key in DNS.

The storefront’s `/api` write routes are for same-origin browser requests. They require the storefront’s exact `Origin` (including scheme and port) and reject conflicting Fetch Metadata. Server integrations should use the authenticated upstream reseller API instead. The signed `/_noren/revalidate` callback is independent of browser cookies.

## Commands

```bash
pnpm dev
pnpm typecheck
pnpm build
pnpm deploy
```
