# Noren

Edge reseller storefront for **Misebako** running on Cloudflare Workers. Built with [vinext](https://github.com/cloudflare/vinext), React 19, Mantine 9, [`@misebako/sdk`](https://github.com/misebako/packages/tree/main/packages/sdk), [`@misebako/i18n`](https://github.com/misebako/packages/tree/main/packages/i18n), and [`@misebako/ui`](https://github.com/misebako/packages/tree/main/packages/ui).

## Features

- **Edge-Cached Catalog & Help Center:** Multi-tier caching across L1 isolate memory (10 s) and L2 Cloudflare KV (`NOREN_CACHE`, 5 min stale-while-revalidate with 24 h stale fallback), using conditional `ETag` (`304`) requests and graceful suspended/disabled fallback.
- **Localized Storefront & Display FX:** Server-rendered catalog (`/products`, `/products/[skuId]`, `/products/p/[productId]`), search, help center (`/help`, `/help/[slug]`), referral attribution (`/r/[code]`), automatic locale resolution (`en-US`, `zh-CN`, `zh-HK`), display-currency conversion, and light/dark/auto appearance switching.
- **Cart, Dynamic Quotes & Checkout Handoff:** Fixed-price and dynamic quote-form cart items (`/cart`, `/api/price-requests`, `/api/cart/configured`), promo-code preview, and idempotent checkout creation (`/api/checkout`) handing off to the upstream Misebako payment page.
- **My Orders:** Expand an order to see its items, search by order number or full item ID, and reopen an unpaid checkout. Product names open the catalog; **View** opens item details (`/orders/[id]`) for delivered codes, missing information, cancellation, and refund requests. Older upstream servers without order groups show individual items.
- While a payment is pending, the list refreshes automatically. A numbered checkout that expires moves from **Awaiting Payment** to **Closed**; expand it to see why it closed. Closed checkouts have no **Pay** action.
- **Account:** Email OTP login, main-store authentication handoff, device sign-out, and phone binding or rebinding (`/account`). Once signed in, **My Orders** and **Settings** share one account navigation: a sidebar on wide screens, a tab strip on phones, and the same list in the avatar menu.

## Prerequisites

- **Node.js 24+** and **pnpm 12**
- A **Cloudflare Workers** account with a KV namespace bound as `NOREN_CACHE` in [`wrangler.jsonc`](wrangler.jsonc)
- An upstream **Misebako** store with a reseller edge API key (`reseller:serve`) created under **API Keys → Reseller Store**

## Configuration

| Variable / Binding | Type | Required | Description |
| --- | --- | --- | --- |
| `UPSTREAM_ORIGIN` | Env / Secret | Yes | Origin of the upstream Misebako main store (e.g. `https://store.example.com`). |
| `MIS_API_KEY` | Secret | Yes | Reseller store edge API key bound to this store in Misebako **API Keys → Reseller Store** (`reseller:serve`). |
| `MIS_WEBHOOK_SECRET` | Secret | No | HMAC-SHA256 secret for instant `/_noren/revalidate` cache purges. Automatically synced from the upstream `X-Reseller-Webhook-Key` response header when omitted. |
| `NOREN_CACHE` | KV Namespace | Recommended | Cloudflare KV namespace binding configured in `wrangler.jsonc` for L2 catalog, help, and webhook-key caching. |

For local development, copy `.dev.vars.example` to `.dev.vars` and fill in `UPSTREAM_ORIGIN` and `MIS_API_KEY`. For production deployments, store secrets with `wrangler secret put`:

```sh
wrangler secret put UPSTREAM_ORIGIN
wrangler secret put MIS_API_KEY
# Optional (auto-synced from upstream when omitted):
# wrangler secret put MIS_WEBHOOK_SECRET
```

## Instant Cache Revalidation

For instant cache purges via `POST /_noren/revalidate`, publish the DNS TXT record shown in the Misebako reseller workspace:

- **Name:** `_misebako.<store-hostname>`
- **Value:** `misebako-reseller=<store-id>`

The upstream Misebako store verifies this TXT record before each push and connects only to a verified public IPv4 address over HTTPS. A missing record, IPv6-only host, or failed DNS check disables push invalidation without affecting normal cache refreshes. Never place `MIS_WEBHOOK_SECRET` or `MIS_API_KEY` in DNS.

Incoming revalidation requests are verified using Web Crypto HMAC-SHA256 (`X-Misebako-Timestamp` and `X-Misebako-Signature`) with bounded clock skew before purging all localized catalog and help entries from L1 memory and `NOREN_CACHE`.

## Security Model

- All mutating `/api/*` routes are strictly scoped to same-origin browser requests (`src/proxy.ts` requires an exact `Origin` match—including scheme and port—and rejects conflicting Fetch Metadata headers).
- Server-to-server integrations should call the authenticated upstream Misebako reseller API directly rather than Noren `/api/*` routes.
- Buyer and quote sessions are stored in `HttpOnly`, `SameSite=Lax` cookies (`Secure` over HTTPS).
- The signed `/_noren/revalidate` endpoint operates independently of browser cookies.

## Development & Deployment

```sh
pnpm install --frozen-lockfile
cp .dev.vars.example .dev.vars

pnpm dev         # Start local Vite / Cloudflare Workers dev server
pnpm typecheck   # Generate Wrangler types and run TypeScript check
pnpm build       # Build production Workers bundle via vinext
pnpm deploy      # Deploy to Cloudflare Workers via vinext
```

## Related Open-Source Projects

- [`@misebako/sdk`](https://github.com/misebako/packages/tree/main/packages/sdk) — Shared TypeScript contracts, money helpers, HMAC verification, and typed reseller edge client.
- [`@misebako/i18n`](https://github.com/misebako/packages/tree/main/packages/i18n) — Shared zero-React buyer translations, API error messages, and locale negotiation helpers.
- [`@misebako/ui`](https://github.com/misebako/packages/tree/main/packages/ui) — Shared router-agnostic React 19 + Mantine 9 commerce UI components and themes.

## License

Licensed under the [Apache License, Version 2.0](LICENSE).
