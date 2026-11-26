# Noren — Edge Reseller Store for Misebako

Lightweight Cloudflare Workers storefront template for **Misebako** reseller stores (**分销店**), built on [vinext](https://github.com/cloudflare/vinext), React 19, Mantine 9, [`@misebako/sdk`](https://github.com/misebako/sdk), and [`@misebako/ui`](https://github.com/misebako/ui).

## Environment Variables / Secrets

- `UPSTREAM_ORIGIN`: Origin of the upstream Misebako main store (e.g. `https://store.example.com`).
- `MIS_API_KEY`: Reseller store edge API key bound in Misebako `/workspace/resellers` (`reseller:serve`).
- `MIS_WEBHOOK_SECRET` *(optional)*: HMAC secret for instant `/_noren/revalidate` cache purges (also synced automatically via `X-Reseller-Webhook-Key`).

## Commands

```bash
pnpm dev
pnpm typecheck
pnpm build
pnpm deploy
```
