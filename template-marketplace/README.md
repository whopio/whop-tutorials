# Stax (Template Marketplace)

A multi-seller marketplace for digital templates where any signed-in user can become a seller with their own Whop subaccount, upload templates with preview images plus either downloadable files or a share/duplicate URL, and publish for one-time purchase. Buyers browse the Tool x Category catalog, pay in a checkout modal on the template page (Whop Elements, so there is no redirect to whop.com and no sign-in wall), land on a payment-keyed access page, leave star reviews on what they bought, and redeem seller-issued promo codes at checkout. The platform takes a configurable percentage fee (default 5%) via `application_fee_amount` on every paid sale. Built with Next.js 16, Prisma 7, UploadThing, the Whop SDK (`@whop/sdk` 2.8.1) and Whop Elements (`@whop/elements` 1.10.0).

Companion code for the article [How to build a template marketplace with Next.js and Whop](https://whop.com/blog/build-a-template-marketplace/).

## Features

- **OAuth Authentication** - Whop OAuth 2.1 with PKCE + nonce, iron-session encrypted cookies
- **Seller Onboarding** - Each seller gets a subaccount via `accounts.create({ email, title, external_id })` on the platform's Account API key (the account that owns the key becomes the parent, and `external_id` makes a retry return the same subaccount). Hosted KYC via `accountLinks.create({ account_id, use_case: "account_onboarding" })`, and a sandbox shortcut that auto-approves KYC for fast dev iteration
- **Multi-Tool Catalog** - Tool axis (Notion, Figma, Webflow, Framer, WordPress, Code, Word, Excel, PowerPoint, AI Prompts) and Category axis (Productivity, Project Management, Landing Pages, Dashboards, Branding, Dev Boilerplates, Marketing, Finance)
- **Hybrid Delivery** - Each template is either a downloadable file bundle or a share URL revealed post-purchase, chosen by the seller at upload time
- **UploadThing Two-Route Pattern** - `preview` (public, 8MB images) and `downloadable` (page-gated, 16MB mixed types) with shared seller-ownership middleware
- **Direct Charges with Application Fees** - Publishing runs `products.create({ account_id })` and `checkoutConfigurations.create` with an inline one-time `variant` on the seller's subaccount. `application_fee_amount` is the platform's cut and the rest lands on the seller's subaccount. When a buyer clicks Buy, `/api/templates/[id]/checkout` creates a fresh checkout configuration from the stored variant ID, and the modal mounts Whop Elements' `<Checkout>` and `<CheckoutElement>` with it.
- **Payment-Keyed Access Page** - `/access/[receiptId]` is public and keyed on the Whop payment ID. After paying, Whop sends the buyer to the checkout's `redirect_url` (`/access?template=...`), which forwards to `/access/pay_...`. If the webhook hasn't landed yet, the page refreshes every 2 seconds until the Purchase row appears.
- **Free Templates Bypass Whop** - `price === 0` skips all SDK calls and writes Purchase rows directly
- **Webhook-Driven Reconciliation** - One webhook on the platform account with "Subaccount events" turned on. `unwrapWebhook` from `@whop/sdk/helpers` verifies the signature with the raw `ws_` secret, the handler dedupes by `event.id`, and `payment.succeeded` upserts the Purchase. It finds the template from the `template_id` metadata the checkout copies onto the payment, and checks it against `variant_id` (older webhook versions send `plan_id` or a nested `plan`, which it also reads).
- **Purchase-Gated Access Pages** - File downloads or revealed share URL on `/templates/[slug]/access`, gated by a Purchase row keyed on `(userId, templateId)`
- **Verified-Buyer Star Reviews** - 1-5 stars with optional title + body, one review per buyer per template, sellers can't review their own work, aggregate ratings computed per request
- **Seller-Issued Promo Codes** - `promoCodes.list / create / delete` with `account_id`, routed directly through the Whop SDK with no local mirror. 100%-off codes are explicitly rejected on paid templates because they break `application_fee_amount` math
- **Hosted Payout Portal** - `accountLinks.create({ account_id, use_case: "payouts_portal" })` returns a hosted URL sellers visit to withdraw earnings
- **Custom Pagination + Search + Filters** - `/templates` supports Tool, Category, full-text search, and sort, all from `searchParams` with no extra state library
- **Cache Components** - `cacheComponents: true`, `"use cache"` on the catalog and detail queries, `revalidateTag(tag, { expire: 0 })` after every write (route handlers can't call `updateTag`), and Suspense skeletons around per-request reads

## Tech Stack

| Technology | Purpose |
|------------|---------|
| [Next.js 16](https://nextjs.org/) | App Router, React 19, Turbopack, Cache Components |
| [TypeScript](https://www.typescriptlang.org/) | Type safety |
| [Prisma 7](https://www.prisma.io/) | ORM with `@prisma/adapter-pg` driver adapter, `prisma-client` generator output to `src/generated/prisma` |
| [PostgreSQL](https://www.postgresql.org/) (via [Neon](https://neon.tech/)) | Cloud database, provisioned through Vercel Marketplace |
| [Whop SDK](https://docs.whop.com/) | `@whop/sdk` 2.8.1: subaccounts, products, checkout configurations, webhook verification, promo codes, account links |
| [Whop Elements](https://docs.whop.com/) | `@whop/elements` + `@whop/elements-react` 1.10.0: the in-app checkout |
| [UploadThing](https://uploadthing.com/) | File storage for preview images + downloadable bundles (16MB max) |
| [Iron Session](https://github.com/vvo/iron-session) | Encrypted cookie sessions, no DB session table |
| [Zod 4](https://zod.dev/) | Runtime validation at API boundaries, lazy Proxy for the env var schema |
| [Tailwind CSS v4](https://tailwindcss.com/) | CSS-first theming via `@theme`. Dark mode follows the system setting, and a header button overrides it for the page (no theme provider) |
| [Vercel](https://vercel.com/) | Hosting, build configured via TypeScript `vercel.ts` |

## Getting Started

### Prerequisites

- Node.js 20.9+ (Next.js 16's minimum)
- A [Vercel](https://vercel.com) account (Neon is provisioned through the Vercel Marketplace)
- A [Whop sandbox](https://sandbox.whop.com) account for development
- An [UploadThing](https://uploadthing.com) account

### 1. Clone the repository

```bash
git clone https://github.com/whopio/whop-tutorials.git
cd whop-tutorials/template-marketplace
```

### 2. Install dependencies

```bash
npm install
```

### 3. Provision Neon through Vercel

Connect a Vercel project to this repo. Storage > Create Database > Neon. The integration auto-populates `DATABASE_URL` (pooled) and `DATABASE_URL_UNPOOLED` (direct, used by Prisma CLI) across all environments.

### 4. Set up environment variables

```bash
cp .env.example .env.local
```

Open `.env.local` and fill in:

- `DATABASE_URL` and `DATABASE_URL_UNPOOLED` - pulled from Vercel via `vercel env pull .env.local`
- `WHOP_CLIENT_ID`, `WHOP_CLIENT_SECRET` - sandbox.whop.com > Developer > your app > OAuth tab
- `WHOP_API_KEY` - the platform account's Account API key (see step 5 for the permissions it needs)
- `WHOP_WEBHOOK_SECRET` - Developer > Webhooks > the platform webhook's secret, starts with `ws_`. Paste it as is. `unwrapWebhook` encodes it itself
- `SESSION_SECRET` - generate with `openssl rand -base64 32`
- `NEXT_PUBLIC_APP_URL` - your Vercel URL in production. In dev, `http://localhost:3000` works for browsing and selling, but Whop only redirects to https URLs, so use a tunnel (ngrok, Cloudflare Tunnel) or a preview deploy to test the return trip after checkout and the payout portal
- `UPLOADTHING_TOKEN` - uploadthing.com > your project > settings
- `WHOP_SANDBOX` - `true` in development, unset in production
- `PLATFORM_FEE_PERCENT` - default `5`

Note that `vercel env pull` writes sensitive variables as empty strings, so fill the Whop keys and secrets in by hand.

### 5. Configure the Whop sandbox

In `sandbox.whop.com`:

1. **Create a whop.** This is the platform account. Every seller subaccount is created under it.
2. **Developer > Create app**. Copy the Client ID and Client Secret.
3. **OAuth tab > Redirect URIs** > add `http://localhost:3000/api/auth/callback` and `https://<your-vercel-url>.vercel.app/api/auth/callback`. Enable the `oauth:token_exchange` permission.
4. **Developer > Account API keys** > create a key on the platform account and copy it to `WHOP_API_KEY`. It needs at least `company:create_child`, `access_pass:create`, `checkout_configuration:create`, `plan:create`, `promo_code:create`, `promo_code:delete` and `company:balance:read`. Account links (onboarding and the payout portal) fail with a 400 without `company:balance:read`.
5. **Developer > Webhooks** > create a webhook on the platform account pointing to `https://<your-vercel-url>.vercel.app/api/webhooks/whop`. Subscribe to `payment.succeeded` and **turn on "Subaccount events"**, so payments on sellers' subaccounts fire on this one webhook. Copy the signing secret to `WHOP_WEBHOOK_SECRET`.

### 6. Push the database schema

```bash
npx prisma generate
npx prisma db push
```

Prisma 7's `db push` no longer runs `generate`, so run both.

### 7. Run the development server

```bash
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

The repo ships no images, and `public/seed-thumbnails/` is gitignored. The signed-out homepage's "Sell your templates" strip and the `/sell` page show artwork from that folder: `aperture-portfolio-theme-for-photographers.webp`, `claude-system-prompt-for-code-review.webp` and `block-first-wordpress-starter-theme.webp` on the homepage, and `aperture-project.webp` on `/sell`. Drop in any 16:9 images with those names. Without them, those spots show a striped placeholder. Fonts (Archivo and DM Sans) load through `next/font/google`, so there are no font files either.

## Project Structure

```
template-marketplace/
|-- prisma/
|   `-- schema.prisma                  # 7 models (User, SellerProfile, Template, TemplateFile, Purchase, Review, WebhookEvent)
|-- public/tool-icons/                 # SVG icons for the Tool axis
|-- src/
|   |-- app/
|   |   |-- page.tsx                   # Landing
|   |   |-- sign-in/                   # OAuth start CTA
|   |   |-- templates/                 # Catalog, detail (checkout modal), access page, review form
|   |   |-- access/route.ts            # Checkout return: forwards to /access/[paymentId]
|   |   |-- access/[receiptId]/        # Payment-keyed access page + ProcessingAccess poller
|   |   |-- sellers/[username]/        # Public seller profile
|   |   |-- sell/                      # Become-a-seller landing, dashboard, template editor
|   |   |-- dashboard/                 # Buyer purchase history
|   |   `-- api/
|   |       |-- auth/{login,callback,logout}/
|   |       |-- sell/{onboard,payouts,templates/...}/
|   |       |-- templates/[id]/{checkout,purchase,reviews}/
|   |       |-- uploadthing/
|   |       `-- webhooks/whop/         # payment.succeeded receiver
|   |-- components/                    # Header, Footer, TemplateCard, CheckoutModal, PromoCodesPanel, ReviewForm, etc.
|   |-- constants/                     # Tool/Category enum metadata + lookup helpers
|   `-- lib/
|       |-- env.ts                     # Zod env schema (lazy Proxy)
|       |-- prisma.ts                  # Singleton with PrismaPg driver adapter
|       |-- session.ts                 # iron-session config
|       |-- auth.ts                    # requireAuth / requireSeller / isAuthenticated
|       |-- whop.ts                    # One WhopClient (sandbox-aware), the Elements environment and the webhook secret
|       |-- uploadthing.ts             # Typed React helpers
|       |-- slug.ts                    # Unique template slug generation
|       |-- username.ts                # Unique seller username generation
|       `-- templates.ts               # Shared list query (filters + pagination + ratings), cached
|-- next.config.ts
|-- prisma.config.ts                   # Prisma 7 CLI config (loads .env.local, falls back when DATABASE_URL_UNPOOLED missing)
|-- vercel.ts                          # buildCommand: prisma generate + db push + next build
`-- package.json
```

## Database Schema

```
User --- SellerProfile --- Template --- TemplateFile
  |          |                |
  |          `-- Purchase ----+
  |                |
  `-- Purchase ---+
  |
  `-- Review --- Template

WebhookEvent (standalone idempotency table)
```

Seven models. `User` is keyed by `whopUserId` (the OAuth `sub`). `SellerProfile.whopCompanyId` holds the seller's subaccount ID (`biz_...`), which owns their products and receives their earnings. `Template` carries the Whop product ID, the variant ID (in `whopPlanId`) and the hosted checkout URL once published. The column names predate Whop's subaccount and variant naming and are kept so existing databases need no migration. `TemplateFile.kind` distinguishes preview images from downloadable files. `Purchase` is the buyer's access record, keyed `@@unique([userId, templateId])`, and also stores the `whopPaymentId` the access page looks up. `Review` is purchase-gated, also `@@unique([userId, templateId])`. `WebhookEvent.id` is Whop's event ID, used to dedupe webhook deliveries.

All prices are integer cents.

## Payment Flow

1. **Seller onboards** - `accounts.create({ email, title, external_id })` creates the seller's subaccount under the platform account that owns the API key. In sandbox `kycComplete` is set to `true` immediately. In production the seller completes Whop-hosted KYC through `accountLinks.create({ account_id, use_case: "account_onboarding" })`.
2. **Seller publishes a template** - `products.create({ account_id })` on the seller's subaccount, then `checkoutConfigurations.create({ mode: "payment", redirect_url, variant })`, where `variant` is `{ account_id, product_id, initial_price, application_fee_amount, billing_type: "one_time" }`. The variant ID and `purchase_url` are stored on the Template.
3. **Buyer pays** - clicks Buy on `/templates/[slug]`. The modal asks `/api/templates/[id]/checkout` for a checkout configuration (`account_id`, `variant_id`, `redirect_url`, and `metadata.template_id`) and mounts Whop Elements with its ID. No sign-in is needed. Whop charges the buyer on the seller's subaccount and keeps the application fee for the platform. Whop then sends the buyer to `redirect_url` with `payment_id` and `status=success`, and `/access` forwards to `/access/[paymentId]`.
4. **Webhook reconciliation** - `payment.succeeded` fires on the platform webhook (with "Subaccount events" on). The handler verifies the signature with `unwrapWebhook`, dedupes by `event.id`, finds the Template from `metadata.template_id` and checks it against `variant_id`, upserts the buyer's User (with the email from the payload, or a placeholder), and upserts the Purchase with the payment ID.
5. **Buyer accesses** - `/access/[receiptId]` finds the Purchase by `whopPaymentId` and renders file downloads or the revealed share URL. Signed-in buyers also get `/templates/[slug]/access`, gated by a Purchase row keyed on `(session.userId, templateId)`, and their library on `/dashboard`.
6. **Seller withdraws** - the dashboard "Manage payouts" button hits `/api/sell/payouts`, which mints a fresh `accountLinks.create({ account_id, use_case: "payouts_portal" })` URL. The seller manages their Whop balance in Whop's hosted portal.
7. **Free templates** skip steps 2-4. POST to `/api/templates/[id]/purchase` creates the Purchase directly.
8. **Promo codes** flow through Whop. The seller creates a code via `promoCodes.create({ account_id, product_ids, code, promo_type, amount_off })`. Whop applies the discount at checkout, and the application fee stays fixed, so the discount comes out of the seller's revenue, not the platform's.

On a $15 sandbox sale with the default 5% fee, the payment's fee list shows a $0.75 application fee and $1.13 of card processing fees, and the seller's subaccount receives $13.12.

Edge cases:

- 100%-off percentage codes on paid templates are explicitly rejected at creation time because `application_fee_amount` can't exceed the total. Free distribution should use the free-template path (price = 0) instead.
- Webhook retries are deduped via the `WebhookEvent` primary key (Whop's event ID).
- SDK 2.x errors carry the HTTP status on `statusCode` (there is no `status`), and the routes read it to pass Whop's 4xx responses through.
- Hard-deleting a template with any Purchase is rejected with a 409 so buyers don't lose access they paid for. Sellers archive instead, which hides the template but preserves access.

## Sandbox vs Production

| Environment | Dashboard | API | Payments |
|-------------|-----------|-----|----------|
| **Sandbox** | sandbox.whop.com | sandbox-api.whop.com/api/v1 | Test cards only |
| **Production** | whop.com | api.whop.com/api/v1 | Real payments |

Set `WHOP_SANDBOX=true` in `.env.local` during development. `lib/whop.ts` then passes `environment: WhopEnvironment.Sandbox` to the SDK client (SDK 2.x reads no env vars by itself), the OAuth flow targets the sandbox authorize and token endpoints, and Elements runs with `environment="sandbox"`. Unset `WHOP_SANDBOX` in production to use the live API.

### Test Cards (Sandbox)

- `4242 4242 4242 4242` - Successful payment
- `4000 0000 0000 0002` - Declined payment
- Any future expiration date and any 3-digit CVC

## Deployment (Vercel)

1. Push to GitHub.
2. Import the project in [Vercel](https://vercel.com).
3. Add the Neon integration (Storage > Create Database > Neon). It auto-populates `DATABASE_URL` and `DATABASE_URL_UNPOOLED`.
4. Add all other environment variables from `.env.example` in Project Settings > Environment Variables. In production, **omit** `WHOP_SANDBOX`. In preview, set `WHOP_SANDBOX=true` and use sandbox Whop credentials.
5. Update the Whop OAuth redirect URI to your Vercel URL: `https://<your-app>.vercel.app/api/auth/callback`.
6. Update the Whop webhook URL to `https://<your-app>.vercel.app/api/webhooks/whop`. Make sure "Subaccount events" is on.
7. The build pipeline is configured via `vercel.ts`: `prisma generate && prisma db push && next build`.

Going live means a production Account API key with the same permissions, a new webhook on the production platform account, new OAuth credentials, and `WHOP_SANDBOX` unset.

## Documentation

- [How to build a template marketplace with Next.js and Whop](https://whop.com/blog/build-a-template-marketplace/) - The full tutorial this folder accompanies (written for an earlier version of this code: it uses the retired `@whop/checkout` embed and two API keys)
- [`docs/template-marketplace.md`](docs/template-marketplace.md) - The article's reference walkthrough for `@whop/sdk` 2.4.0, also what its "Build this with AI" button downloads. It hasn't been updated to Elements yet
- [Whop docs: Payouts & Marketplaces](https://docs.whop.com/) - Subaccounts, application fees, payouts, webhooks
- [UploadThing docs](https://docs.uploadthing.com/) - File router config, typed React helpers

## Disclaimer

This project is for **educational purposes only** and is not intended for production use as-is. It demonstrates the core marketplace pattern on top of Whop (subaccounts + application fees + Elements checkout + webhooks + promo codes) but omits security hardening, rate-limiting, observability, and scalability measures a real platform would need.

## License

MIT

## Acknowledgments

- [Whop](https://whop.com) for the payment infrastructure
- [UploadThing](https://uploadthing.com) for file storage
- [Neon](https://neon.tech) and [Vercel](https://vercel.com) for the database and hosting
- [Prisma](https://prisma.io) for the ORM
