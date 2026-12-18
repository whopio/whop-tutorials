# Stax: Template Marketplace Tutorial (LLM Context)

Condensed reference for building Stax, a multi-seller marketplace for digital templates (Notion, Figma, Webflow, Framer, WordPress, code, Word, Excel, PowerPoint, AI prompts) built on Next.js and Whop. Non-obvious code (Whop SDK calls, OAuth/PKCE, the publish flow with `application_fee_amount`, the per-buyer checkout session and Whop Elements modal, the checkout return route, webhook handler, UploadThing two-route pattern, promo codes, payouts portal) is included in full. Standard React/Next.js UI files are described in prose so the LLM can generate them.

---

## 1. Overview

**Product:** Stax, a multi-seller marketplace where any signed-in user can become a seller with their own Whop subaccount, upload digital templates with preview images and either downloadable files or a share/duplicate URL, publish for one-time purchase, and earn a payout via Whop's hosted portal. Buyers browse the Tool × Category catalog, pay in a checkout modal on the template page (Whop Elements renders the checkout inside Stax, so buyers never leave the site and need no account), leave star reviews on what they bought, and redeem seller-issued promo codes at checkout.

**Business model:** Direct charges with application fees via Whop for Platforms.

- One-time payment per template (no subscriptions, no license tiers, no recurring billing)
- Platform takes a configurable percentage fee (default 5% via `PLATFORM_FEE_PERCENT`) on every paid sale
- Sellers withdraw earnings through Whop's hosted payout portal (linked via `accountLinks.create({ use_case: "payouts_portal" })`)
- Promo codes are issued by sellers through `whop.promoCodes.create` and live in Whop only — no local mirror

**Tech stack**

| Category | Technology |
|----------|-----------|
| Framework | Next.js 16 (App Router), React 19, Turbopack |
| Styling | Tailwind CSS v4 (CSS-first via `@theme`), `lucide-react`, Archivo + DM Sans via `next/font/google`. Dark mode follows the system setting, with a header toggle |
| Auth | Whop OAuth 2.1 (PKCE + nonce) + iron-session 8 (encrypted cookie, no DB sessions) |
| Payments | Whop for Platforms: `accounts.create` (one subaccount per seller), `products.create`, and `checkoutConfigurations.create` with an inline one-time `variant` carrying `application_fee_amount` at publish time, then a fresh checkout configuration per buyer from the stored variant ID. Checkout runs in Whop Elements (`@whop/elements` + `@whop/elements-react` 1.10.0) |
| Promo codes | Whop Promo Codes API — `promoCodes.list / create / delete`, no local model |
| Payouts | Whop hosted payout portal via `accountLinks.create({ use_case: "payouts_portal" })` |
| Database | PostgreSQL via Neon (Vercel Marketplace integration, cloud-only) |
| ORM | Prisma 7 with `@prisma/adapter-pg` driver adapter (no native binary; `prisma-client` generator outputs to `src/generated/prisma`) |
| File storage | UploadThing 7 — two typed file routes (`preview` public, `downloadable` page-gated), 16MB max |
| Validation | Zod 4 (lazy Proxy for env vars, runtime validation on API boundaries) |
| Deployment | Vercel, build configured via `vercel.ts` (TypeScript) |

**Pages**

- `/` — Landing page: hero, search, trending templates, tool-bucket cards, seller CTA
- `/sign-in` — Whop OAuth start (just a CTA, the real flow lives in `/api/auth/login`)
- `/templates` — Catalog with Tool × Category filters, full-text search, custom pagination
- `/templates/[slug]` — Template detail with preview gallery, delivery indicator, price + Buy/Get-free button. The Buy button asks `/api/templates/[id]/checkout` for a checkout session and opens a portal-based modal with Whop Elements' `<Checkout>` inside it — no sign-in required. Reviews list and ratings summary
- `/templates/[slug]/access` — Account-gated download page for signed-in buyers (uses their Stax session)
- `/access/[receiptId]` — Public payment-keyed download page. The segment is the Whop payment ID (`pay_...`). Buyers reach it through the `/access` return route right after paying, through the modal's success panel on http localhost, or from a bookmark. Identity comes from possession of the payment ID; the underlying Purchase row is created by the `payment.succeeded` webhook
- `/templates/[slug]/review/new` — Purchase-gated review form (1–5 stars + optional title/body)
- `/sellers/[username]` — Public seller profile (headline, bio, published templates)
- `/sell` — Become a seller landing (creates the seller's Whop subaccount)
- `/sell/dashboard` — Seller dashboard: earnings stats, template management table, payouts CTA, link to bio editor
- `/sell/templates/new` — Create-template form (tool, category, delivery type, price)
- `/sell/templates/[id]/edit` — Edit form: copy, files (uploads + reorder + delete), share URL, publish/unpublish/archive/delete, promo codes panel
- `/dashboard` — Buyer dashboard: purchase history with quick links to each `/access` page

**API routes**

- `GET /api/auth/login` — Generates PKCE verifier + challenge, `state`, `nonce`, sets two short-lived httpOnly cookies (verifier + state), redirects to `/oauth/authorize`
- `GET /api/auth/callback` — Verifies state cookie, exchanges code for tokens (JSON body, `client_secret` required even with PKCE), fetches `/oauth/userinfo`, upserts User by `whopUserId`, writes iron-session cookie, redirects home
- `POST /api/auth/logout` — Destroys session, redirects home (POST-only so RSC link prefetch can't log users out)
- `POST /api/sell/onboard` — Creates the seller's subaccount via `whop.accounts.create({ email, title, external_id: user.id })` (`external_id` makes a retry return the same subaccount), creates the SellerProfile row, in sandbox marks KYC complete immediately; in production returns a Whop-hosted `accountLinks.create({ account_id, use_case: "account_onboarding" })` URL that brings the seller back to `/sell/dashboard`
- `POST /api/sell/payouts` — Mints an `accountLinks.create({ account_id, use_case: "payouts_portal" })` URL for the dashboard "Manage payouts" button (the API key needs `company:balance:read`)
- `POST /api/sell/templates` — Create draft template (validated with Zod, generates unique slug)
- `PATCH /api/sell/templates/[id]` — Update template fields
- `DELETE /api/sell/templates/[id]` — Hard delete (only allowed when zero purchases; otherwise tells the seller to archive)
- `POST /api/sell/templates/[id]/archive` — Soft archive (buyers keep access; product hidden from marketplace)
- `DELETE /api/sell/templates/[id]/archive` — Un-archive back to DRAFT (must republish to make purchasable)
- `POST /api/sell/templates/[id]/publish` — Validates the template is ready, creates the Whop product on the seller's subaccount and a checkout configuration with an inline one-time `variant` carrying `application_fee_amount`, stores `whopProductId`, `whopPlanId` (the variant ID) and `whopCheckoutUrl`. Free templates skip all Whop calls and just flip status to PUBLISHED
- `DELETE /api/sell/templates/[id]/files/[fileId]` — Delete a preview or downloadable file row; falls back the thumbnail to the next preview if needed
- `GET / POST /api/sell/templates/[id]/promo-codes` — Lists / creates promo codes by routing directly to `whop.promoCodes`. No DB writes
- `DELETE /api/sell/templates/[id]/promo-codes/[codeId]` — Archives a promo code via `whop.promoCodes.delete`
- `POST /api/templates/[id]/checkout` — Creates a checkout configuration for one buyer from the stored variant ID (`account_id`, `variant_id`, `metadata.template_id`, and an https `redirect_url`) and returns `{ sessionId, returnUrl }` for the Elements modal. No sign-in
- `GET /access` — Checkout return route. Reads `payment_id` (from `redirect_url`) or `payment` (from the Checkout element's `returnUrl`) and forwards to `/access/[paymentId]`. Failed or canceled payments go back to the template page
- `POST /api/templates/[id]/purchase` — Free-template direct purchase (skips Whop entirely, just creates a Purchase row)
- `POST / DELETE /api/templates/[id]/reviews` — Purchase-gated upsert / delete of the buyer's review
- `GET / POST /api/uploadthing` — UploadThing route handler bound to the typed `ourFileRouter`
- `POST /api/webhooks/whop` — Verifies the Whop signature with `unwrapWebhook`, dedupes by event ID, handles `payment.succeeded` by upserting the Purchase (template from `metadata.template_id`, checked against `variant_id`). Configured on the platform account with "Subaccount events" turned on, so payments on every seller's subaccount arrive here

**End-to-end flow**

1. Buyer or seller signs in via Whop OAuth (PKCE + nonce). The callback upserts a User row by `whopUserId` (the `sub` from `/oauth/userinfo`) and writes the iron-session cookie.
2. A signed-in user clicks "Become a seller" on `/sell`. The server calls `whop.accounts.create({ email, title, external_id })`, which creates the seller's subaccount under the platform account that owns the Account API key. In sandbox the SellerProfile is saved with `kycComplete: true` immediately; in production it's saved with `kycComplete: false` and the seller is sent to `whop.accountLinks.create({ account_id, use_case: "account_onboarding" }).url`, which brings them back to `/sell/dashboard`. Stax doesn't gate anything on `kycComplete`: verification happens on Whop's side, in the hosted onboarding and payout portal.
3. The seller creates a draft template (title, description, price, tool, category, delivery type). The DB row is saved as `status: DRAFT`. They upload preview images on the `preview` UploadThing route (8MB image, public) and either downloadable files on the `downloadable` route (16MB mixed types, page-gated) or a share URL.
4. The seller clicks Publish. The publish route validates that the template has a title, description, at least one preview image, and either at least one downloadable file or a share URL. Free templates (price = 0) skip Whop and flip straight to PUBLISHED. Paid templates trigger `whop.products.create({ account_id: seller.whopCompanyId })` then `whop.checkoutConfigurations.create({ mode: "payment", redirect_url, variant: { account_id, product_id, currency, initial_price, billing_type: "one_time", application_fee_amount, title } })`, with prices in dollars. The variant ID is saved as `whopPlanId` and the `purchase_url` as `whopCheckoutUrl`.
5. A buyer hits `/templates/[slug]` and clicks Buy. **No sign-in required** — the button POSTs to `/api/templates/[id]/checkout`, which creates a checkout configuration for the stored variant with `metadata.template_id` and `redirect_url: /access?template=[slug]` (https only). The modal mounts `<WhopElements>`, `<Checkout checkoutConfiguration={sessionId}>` and `<CheckoutElement />` from `@whop/elements-react`. Whop handles buyer identity (it collects the email and sends the receipt), charges the buyer on the seller's subaccount and keeps the application fee for the platform. Whop then sends the buyer to `redirect_url` with `payment_id` and `status=success`, and the `/access` route forwards to `/access/[paymentId]`. On http localhost there's no `redirect_url`, so `onComplete` swaps the modal to a confirmation panel with a link to `/access/[paymentId]` instead.
6. Whop fires `payment.succeeded` to the webhook on the platform account ("Subaccount events" on). The handler verifies the signature, dedupes by event ID via a `WebhookEvent` insert, finds the Template from `metadata.template_id` (or by `whopPlanId = variant_id` for payments made through the hosted `purchase_url`, which carry no metadata of ours) and checks it against `variant_id`, upserts the buyer's User (matching `payment.user.id` to `whopUserId` — creating the row for guest buyers who never signed in), and upserts the Purchase row by `(userId, templateId)` with `whopPaymentId = payment.id`.
7. The buyer lands on `/access/[receiptId]`. That page looks up the Purchase by `whopPaymentId`. If the webhook has already fired it renders the file downloads / share URL straight away; if there's a race it renders a small "finalizing your purchase" component that `router.refresh()`es every 2 seconds until the Purchase appears. Signed-in buyers keep the older `/templates/[slug]/access` route, which gates on the session-bound Purchase row instead.
8. The buyer can leave a 1–5 star review at `/templates/[slug]/review/new`. The API route purchase-gates the write, blocks sellers from reviewing their own work, and upserts on `(userId, templateId)` so one buyer = one review per template. Aggregate ratings are computed per-request via the buyer's template detail page (no denormalized cache).
9. The seller dashboard surfaces earnings (computed by summing `Purchase.pricePaid` minus the platform fee), the template management table, the promo codes panel (every call goes straight to `whop.promoCodes`), and a "Manage payouts" button that hits `/api/sell/payouts` to mint a fresh `payouts_portal` Whop-hosted URL.

---

## 2. Setup

### Scaffold

```bash
npx create-next-app@latest stax --ts --tailwind --eslint --app --src-dir --turbopack --import-alias "@/*"
cd stax
```

### Dependencies

Install everything upfront so `package.json` stays stable as the project grows.

```bash
npm install @whop/sdk@2.8.1 @whop/elements@1.10.0 @whop/elements-react@1.10.0 \
  @prisma/client@7.10.1 @prisma/adapter-pg@7.10.1 prisma@7.10.1 pg iron-session zod \
  lucide-react clsx tailwind-merge uploadthing @uploadthing/react
npm install -D @types/pg @vercel/config dotenv
```

### Environment variables

| Variable | Source |
|----------|--------|
| `DATABASE_URL` | Neon via Vercel Marketplace integration (pooled) |
| `DATABASE_URL_UNPOOLED` | Neon via Vercel Marketplace integration (direct, for CLI) |
| `WHOP_CLIENT_ID` | Whop app → OAuth tab → App ID |
| `WHOP_CLIENT_SECRET` | Whop app → OAuth tab → Client Secret |
| `WHOP_API_KEY` | Developer → Account API keys on the platform account. Creates subaccounts, products, checkout configurations, promo codes and account links (permissions listed below) |
| `WHOP_WEBHOOK_SECRET` | Developer → Webhooks on the platform account, with "Subaccount events" turned on. Starts with `ws_`; paste it as is |
| `SESSION_SECRET` | Generate with `openssl rand -base64 32` (32+ chars) |
| `NEXT_PUBLIC_APP_URL` | Your Vercel URL in production; `http://localhost:3000` in dev. Whop only redirects to https URLs, so test the checkout return and the payout portal through a tunnel or a deploy |
| `UPLOADTHING_TOKEN` | uploadthing.com project settings |
| `WHOP_SANDBOX` | `true` during development (sends SDK and OAuth calls to `sandbox-api.whop.com` and loads Elements in sandbox); unset in production |
| `PLATFORM_FEE_PERCENT` | Platform's cut, default `5` |

The tutorial uses **one Whop API key**: the platform account's Account API key (`WHOP_API_KEY`). It creates every seller subaccount (the account that owns the key becomes the parent, so there's no company ID variable) plus their products, checkout configurations, promo codes and account links. Sign-in runs on the OAuth app's Client ID and Client Secret.

### Whop developer app setup

Use Whop **sandbox** (`sandbox.whop.com`) throughout development. Production switch happens last.

1. Sign in at `sandbox.whop.com` and create a whop. This is the platform account; every seller subaccount is created under it.
2. Developer → Create app → name it "Stax (Sandbox)". From the OAuth tab copy the Client ID and Client Secret.
3. OAuth tab → Redirect URIs → add `http://localhost:3000/api/auth/callback` and `https://<your-vercel>.vercel.app/api/auth/callback`. Enable the `oauth:token_exchange` permission.
4. Developer → Account API keys → create a key on the platform account and copy it to `WHOP_API_KEY`. It needs at least `company:create_child`, `access_pass:create`, `checkout_configuration:create`, `plan:create`, `promo_code:create`, `promo_code:delete` and `company:balance:read`. Account links (onboarding and the payout portal) fail with a 400 without `company:balance:read`.
5. Developer → Webhooks → create a webhook on the platform account pointing to `https://<your-vercel>.vercel.app/api/webhooks/whop`. Subscribe to `payment.succeeded` and **turn on "Subaccount events"** so payments on sellers' subaccounts fire on this one webhook. Copy the signing secret (starts with `ws_`) to `WHOP_WEBHOOK_SECRET`.

### UploadThing setup

Create a project at `uploadthing.com`. From the project settings, copy the API token to `UPLOADTHING_TOKEN`. The token is what the SDK uses to authenticate uploads server-side — no separate keys to configure on the dashboard side.

### Vercel build config

Prisma 7 doesn't run `prisma generate` automatically anymore, and Next.js 16 won't import the generated client if it's missing. A TypeScript `vercel.ts` at the project root configures every deploy to regenerate the client and push the schema before `next build`.

`vercel.ts`:

```ts
import type { VercelConfig } from "@vercel/config/v1";

export const config: VercelConfig = {
  buildCommand: "prisma generate && prisma db push && next build",
};
```

`prisma.config.ts` keeps the schema URL out of the Prisma datasource (Prisma 7 forbids `url` inside the datasource block) and falls back to a placeholder when `DATABASE_URL_UNPOOLED` isn't in `.env.local` (Vercel marks it Sensitive so it doesn't pull):

```ts
import { config } from "dotenv";
config({ path: ".env.local" });

import { defineConfig } from "prisma/config";

const url =
  process.env.DATABASE_URL_UNPOOLED ??
  process.env.DATABASE_URL ??
  "postgresql://user:password@localhost:5432/placeholder";

export default defineConfig({
  schema: "prisma/schema.prisma",
  migrations: { path: "prisma/migrations" },
  datasource: { url },
});
```

### Next.js config

`next.config.ts` turns on Cache Components (see § 9) and lets `next/image` load UploadThing's hosts:

```ts
import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Enable Cache Components (Next 16's PPR successor). Lets us put
  // 'use cache' on data helpers and stream dynamic per-request bits
  // through Suspense, while the static + cached parts prerender.
  // We commit to it globally rather than scope it to specific routes
  // because every page that reads session needs a Suspense boundary
  // either way, and the perf wins on the catalog + detail pages are
  // worth the refactor.
  cacheComponents: true,
  // next/image must opt in to every external image host. UploadThing serves
  // both the modern per-app subdomain (`<appId>.ufs.sh`) and the legacy
  // shared `utfs.io` host; allow both so user-uploaded thumbnails and
  // downloadable previews are routed through the Vercel image optimizer.
  images: {
    remotePatterns: [
      { protocol: "https", hostname: "*.ufs.sh" },
      { protocol: "https", hostname: "utfs.io" },
    ],
  },
};

export default nextConfig;
```

### Global CSS

`src/app/globals.css` imports Tailwind and the UploadThing styles and holds the whole Stax look: lemon (`#F6EE32`), navy (`#151627`) and warm off-white tokens, the ten `--color-tool-*` brand colors behind the tool badges, and the shared classes the pages use. Every color is written as `light-dark(light, dark)`, so one `color-scheme` value flips the palette. By default `:root` uses `color-scheme: light dark` and follows the system setting; `:root[data-theme="light"]` and `:root[data-theme="dark"]` pin it when the visitor uses the header toggle. No theme provider, no hydration race. Display headings use Archivo narrowed with `font-variation-settings: "wdth" …`.

### Root layout

`src/app/layout.tsx` loads DM Sans (`--dm-sans`, interface and body text, with its `opsz` axis) and Archivo (`--archivo`, headings, with its `wdth` axis so the CSS can narrow it) from `next/font/google`, so the repo ships no font files. It renders a skip link, a shared `<Header>` and `<Footer>` around `{children}`. There's no `<ThemeProvider>`: `<ThemeToggle>` (`src/components/ThemeToggle.tsx`, in the header) sets `document.documentElement.dataset.theme` and fires a `stax-theme` event, and its `useDarkMode()` hook lets client components follow the current mode (the checkout modal uses it to theme Whop Elements). The repo ships no images either: `<DemoArt>` (`src/components/DemoArt.tsx`) shows artwork from the gitignored `public/seed-thumbnails/` folder and falls back to a striped placeholder when a file is missing.

---

## 3. Database schema

Seven models. `User` is keyed by `whopUserId` (the OAuth `sub`). `SellerProfile` is the creator profile and stores the seller's `whopCompanyId` — their Whop subaccount ID (`biz_...`), which owns their products and receives their earnings. `Template` is the product, with a `Tool` enum (11 values) and a `Category` enum (9 values) feeding the discovery filters and a `DeliveryType` enum picking between file downloads and a revealed share URL. `TemplateFile` holds rows for both preview images (`kind: PREVIEW`) and downloadable files (`kind: DOWNLOAD`). `Purchase` is the buyer's access record (one per `(userId, templateId)`). `Review` is the 1–5 star rating, also one per `(userId, templateId)`. `WebhookEvent` is the idempotency table, primary-keyed on Whop's event ID. `Template.whopPlanId` holds the Whop variant ID. The `whopCompanyId` and `whopPlanId` column names predate Whop's subaccount and variant naming and are kept so existing databases need no migration.

`prisma/schema.prisma`:

```prisma
generator client {
  provider = "prisma-client"
  output   = "../src/generated/prisma"
}

datasource db {
  provider = "postgresql"
}

model User {
  id          String   @id @default(cuid())
  whopUserId  String   @unique
  email       String
  name        String?
  avatar      String?
  createdAt   DateTime @default(now())
  updatedAt   DateTime @updatedAt

  sellerProfile SellerProfile?
  purchases     Purchase[]
  reviews       Review[]
}

model SellerProfile {
  id            String   @id @default(cuid())
  userId        String   @unique
  username      String   @unique
  headline      String?
  bio           String?
  whopCompanyId String   @unique
  kycComplete   Boolean  @default(false)
  createdAt     DateTime @default(now())
  updatedAt     DateTime @updatedAt

  user      User       @relation(fields: [userId], references: [id], onDelete: Cascade)
  templates Template[]
}

enum Tool {
  NOTION
  FIGMA
  WEBFLOW
  FRAMER
  WORDPRESS
  CODE
  DOCX
  XLSX
  PPTX
  AI_PROMPT
  OTHER
}

enum Category {
  PRODUCTIVITY
  PROJECT_MANAGEMENT
  LANDING_PAGES
  DASHBOARDS
  BRANDING
  DEV_BOILERPLATES
  MARKETING
  FINANCE
  OTHER
}

enum DeliveryType {
  FILE_DOWNLOAD
  SHARE_URL
}

enum TemplateStatus {
  DRAFT
  PUBLISHED
  ARCHIVED
}

enum TemplateFileKind {
  PREVIEW
  DOWNLOAD
}

model Template {
  id              String         @id @default(cuid())
  sellerProfileId String
  title           String
  slug            String         @unique
  description     String
  price           Int
  tool            Tool
  category        Category
  deliveryType    DeliveryType
  shareUrl        String?
  content         String?
  thumbnailUrl    String?
  status          TemplateStatus @default(DRAFT)
  whopProductId   String?
  whopPlanId      String?
  whopCheckoutUrl String?
  createdAt       DateTime       @default(now())
  updatedAt       DateTime       @updatedAt

  sellerProfile SellerProfile  @relation(fields: [sellerProfileId], references: [id], onDelete: Cascade)
  files         TemplateFile[]
  purchases     Purchase[]
  reviews       Review[]
}

model TemplateFile {
  id           String           @id @default(cuid())
  templateId   String
  kind         TemplateFileKind
  fileName     String
  fileKey      String           @unique
  fileUrl      String
  fileSize     Int
  mimeType     String
  displayOrder Int              @default(0)

  template Template @relation(fields: [templateId], references: [id], onDelete: Cascade)
}

model Purchase {
  id            String   @id @default(cuid())
  userId        String
  templateId    String
  whopPaymentId String?
  pricePaid     Int
  createdAt     DateTime @default(now())

  user     User     @relation(fields: [userId], references: [id], onDelete: Cascade)
  template Template @relation(fields: [templateId], references: [id], onDelete: Cascade)

  @@unique([userId, templateId])
}

model Review {
  id         String   @id @default(cuid())
  userId     String
  templateId String
  stars      Int
  title      String?
  body       String?
  createdAt  DateTime @default(now())
  updatedAt  DateTime @updatedAt

  user     User     @relation(fields: [userId], references: [id], onDelete: Cascade)
  template Template @relation(fields: [templateId], references: [id], onDelete: Cascade)

  @@unique([userId, templateId])
}

model WebhookEvent {
  id          String   @id
  processedAt DateTime @default(now())
}
```

`price` is integer cents. `whopPaymentId` on `Purchase` is nullable so the free-template direct path can write rows without going through Whop.

---

## 4. Core libraries

### `src/lib/env.ts` — lazy Zod proxy

Variables get validated only when the code path that needs them runs, not at import time. This lets early parts of the build run before later-part env vars exist.

```ts
import { z } from "zod";

const envSchema = z.object({
  DATABASE_URL: z.string().url(),
  DATABASE_URL_UNPOOLED: z.string().url(),
  WHOP_CLIENT_ID: z.string().min(1),
  WHOP_CLIENT_SECRET: z.string().min(1),
  WHOP_API_KEY: z.string().min(1),
  WHOP_WEBHOOK_SECRET: z.string().min(1),
  SESSION_SECRET: z.string().min(32),
  NEXT_PUBLIC_APP_URL: z.string().url(),
  WHOP_SANDBOX: z.string().optional(),
  UPLOADTHING_TOKEN: z.string().min(1),
  PLATFORM_FEE_PERCENT: z.string().default("5"),
});

type Env = z.infer<typeof envSchema>;

export const env = new Proxy({} as Env, {
  get(_, key: string) {
    const value = process.env[key];
    const field = envSchema.shape[key as keyof typeof envSchema.shape];
    if (field) field.parse(value);
    return value as Env[keyof Env];
  },
});
```

### `src/lib/whop.ts` — one SDK client, sandbox-aware

One `WhopClient`, built from the platform's Account API key, makes every Whop call: subaccounts, products, checkout configurations, promo codes and account links. OAuth runs on manual fetches against `whopOauthBaseUrl`. SDK 2.x reads no env vars by itself, so the sandbox switch is passed explicitly as `environment: WhopEnvironment.Sandbox`. Without it every call goes to production and a sandbox key gets a 401. SDK 2.8.1 sends API version 2026-11-13-1 on every request, so payments carry `variant_id`. The file also exports the trimmed raw webhook secret that the webhook route hands to `unwrapWebhook`, `whopEnvironment` for the Elements modal, and the trimmed `appUrl`.

```ts
import { WhopClient, WhopEnvironment } from "@whop/sdk";

const isSandbox = process.env.WHOP_SANDBOX?.trim() === "true";

// The SDK reads no env vars by itself, so the sandbox switch has to be
// passed explicitly. Without it every call goes to production and a
// sandbox key gets a 401.
const environment = isSandbox
  ? WhopEnvironment.Sandbox
  : WhopEnvironment.Production;

// Trim every Whop credential. Vercel's UI keeps leading and trailing
// whitespace on paste, which makes every API call fail with a 401.
const apiKey = (process.env.WHOP_API_KEY ?? "").trim();

// The raw ws_ secret. unwrapWebhook from @whop/sdk/helpers encodes it
// internally, so we never encode it ourselves.
export const webhookSecret = (process.env.WHOP_WEBHOOK_SECRET ?? "").trim();

/**
 * One client for every Whop call, authenticated with the platform's Account
 * API key (Developer > Account API keys on the platform account). It creates
 * seller subaccounts, their products and checkouts, promo codes, account
 * links and access tokens. Every subaccount it creates sits under the
 * account that owns the key.
 *
 * The SDK sends the API version it was generated from (2026-11-13-1 for
 * 2.8.1) on every request, so payments carry `variant_id`.
 */
export const whop = new WhopClient({
  token: apiKey,
  environment,
});

export const whopEnvironment = isSandbox ? "sandbox" : "production";

export const whopOauthBaseUrl = isSandbox
  ? "https://sandbox-api.whop.com"
  : "https://api.whop.com";

// Trim defends against whitespace pasted into Vercel env-var UI.
export const appUrl = (process.env.NEXT_PUBLIC_APP_URL ?? "").trim();
```

### `src/lib/prisma.ts` — singleton with the `PrismaPg` driver adapter

```ts
import { PrismaClient } from "@/generated/prisma/client";
import { PrismaPg } from "@prisma/adapter-pg";
import { Pool } from "pg";

const pool = new Pool({ connectionString: process.env.DATABASE_URL });
const adapter = new PrismaPg(pool);

const globalForPrisma = globalThis as unknown as { prisma: PrismaClient };

export const prisma =
  globalForPrisma.prisma || new PrismaClient({ adapter });

if (process.env.NODE_ENV !== "production") globalForPrisma.prisma = prisma;
```

### `src/lib/session.ts` — iron-session

```ts
import { getIronSession, type SessionOptions } from "iron-session";
import { cookies } from "next/headers";

export interface SessionData {
  userId?: string;
  whopUserId?: string;
  accessToken?: string;
}

const sessionOptions: SessionOptions = {
  password: process.env.SESSION_SECRET!,
  cookieName: "stax_session",
  cookieOptions: {
    secure: process.env.NODE_ENV === "production",
    httpOnly: true,
    sameSite: "lax",
  },
};

export async function getSession() {
  return getIronSession<SessionData>(await cookies(), sessionOptions);
}
```

### `src/lib/auth.ts` — guards

`requireAuth()` redirects to `/sign-in` if there's no session. `requireSeller()` additionally redirects to `/sell` if the user isn't a seller. `isAuthenticated()` returns the user or null without redirecting (for layouts that need to render both states).

```ts
import { redirect } from "next/navigation";
import { prisma } from "./prisma";
import { getSession } from "./session";

export async function requireAuth() {
  const session = await getSession();
  if (!session.userId) redirect("/sign-in");
  const user = await prisma.user.findUnique({ where: { id: session.userId } });
  if (!user) redirect("/sign-in");
  return user;
}

export async function isAuthenticated() {
  const session = await getSession();
  if (!session.userId) return null;
  return prisma.user.findUnique({ where: { id: session.userId } });
}

export async function requireSeller() {
  const user = await requireAuth();
  const seller = await prisma.sellerProfile.findUnique({
    where: { userId: user.id },
  });
  if (!seller) redirect("/sell");
  return { user, seller };
}

export async function getSellerProfile(userId: string) {
  return prisma.sellerProfile.findUnique({ where: { userId } });
}
```

### `src/lib/slug.ts` and `src/lib/username.ts`

Both follow the same pattern: slugify the input, try the bare slug, append a random 4–5 char suffix on collision, give up after 6 attempts and fall back to a fully-random slug. `slug.ts.generateSlug(title)` enforces a 60-char max for template slugs; `username.ts.generateUsername(seed)` caps usernames at 24 chars and uses `"seller"` as the fallback root.

### `src/lib/templates.ts` — list query helper

Centralizes the filter + pagination + rating-aggregation query so the catalog page, the seller profile page, and the seller dashboard can share it. Returns `{ items: TemplateCardSummary[], total, page, pageSize }`. The `avgRating` is computed in JS from the included reviews rather than via a separate aggregate query — fine for the tutorial's scale; swap for a denormalized column if your marketplace grows past tens of thousands of templates.

Both `listPublishedTemplates` and `getTemplateBySlug` are wrapped in the `'use cache'` directive (see § 9 "Cache Components" below). Cache keys are derived automatically from the function arguments, so paginating, filtering by tool, or searching all get their own cache entries. Tags: the list helper uses `cacheTag('templates')`; the detail helper double-tags with `cacheTag('templates', `template:${slug}`)` so a mutation can bust either the whole catalog or just one row.

### `src/lib/utils.ts` — `cn` helper

```ts
import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}
```

### `src/constants/categories.ts`

Single source of truth for the `TOOLS` and `CATEGORIES` arrays (with labels, CSS variable names, and tool grouping into `clone` vs `file`). Used by the filter UI, the badges on cards, and the create-template form. `toolByValue` and `categoryByValue` are lookup helpers used by `TemplateCard` and the detail page.

---

## 5. Authentication

Whop OAuth 2.1 mandates PKCE. The `nonce` parameter is also required because we request the `openid` scope, and Whop's `/oauth/token` requires `client_secret` in the body even with PKCE (their own docs page omits it; that's a known footgun documented in the Whop OAuth gotchas list).

### `src/app/api/auth/login/route.ts`

Also accepts a `?redirect_to=<path>` query param so callers (like the "Become a seller" CTA on the homepage) can route the user to a specific landing page after sign-in. The target is validated as a same-origin relative path and stored in a short-lived httpOnly cookie that the callback reads.

```ts
import { NextRequest, NextResponse } from "next/server";
import { randomBytes, createHash } from "crypto";
import { appUrl, whopOauthBaseUrl } from "@/lib/whop";

const VERIFIER_COOKIE = "stax_pkce_verifier";
const STATE_COOKIE = "stax_oauth_state";
const REDIRECT_COOKIE = "stax_oauth_redirect";

function base64url(input: Buffer) {
  return input
    .toString("base64")
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/, "");
}

// Only accept same-origin paths like "/sell" — never absolute URLs or
// protocol-relative URLs ("//evil.com") that could redirect off-site.
function safeRedirectTarget(raw: string | null): string | null {
  if (!raw) return null;
  if (!raw.startsWith("/") || raw.startsWith("//")) return null;
  return raw;
}

export async function GET(request: NextRequest) {
  const verifier = base64url(randomBytes(32));
  const challenge = base64url(
    createHash("sha256").update(verifier).digest(),
  );
  const state = base64url(randomBytes(16));
  const nonce = base64url(randomBytes(16));

  const params = new URLSearchParams({
    client_id: process.env.WHOP_CLIENT_ID!,
    redirect_uri: `${appUrl}/api/auth/callback`,
    response_type: "code",
    scope: "openid profile email",
    state,
    nonce,
    code_challenge: challenge,
    code_challenge_method: "S256",
  });

  const response = NextResponse.redirect(
    `${whopOauthBaseUrl}/oauth/authorize?${params.toString()}`,
  );

  response.cookies.set(VERIFIER_COOKIE, verifier, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    maxAge: 60 * 10,
    path: "/",
  });
  response.cookies.set(STATE_COOKIE, state, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    maxAge: 60 * 10,
    path: "/",
  });

  const redirectTo = safeRedirectTarget(
    new URL(request.url).searchParams.get("redirect_to"),
  );
  if (redirectTo) {
    response.cookies.set(REDIRECT_COOKIE, redirectTo, {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
      maxAge: 60 * 10,
      path: "/",
    });
  }

  return response;
}
```

### `src/app/api/auth/callback/route.ts`

Token exchange uses **JSON body** with `Content-Type: application/json`. A `application/x-www-form-urlencoded` body returns 400. `client_secret` is required alongside `client_id` and `code_verifier`. Stax fetches `/oauth/userinfo` rather than decoding the `id_token` JWT — both work; userinfo is more forgiving when the JWT layout shifts. After the session is written, the callback reads the `stax_oauth_redirect` cookie (set by the login route) and routes the user to that path; otherwise it falls back to `/`.

```ts
import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getSession } from "@/lib/session";
import { appUrl, whopOauthBaseUrl } from "@/lib/whop";

const VERIFIER_COOKIE = "stax_pkce_verifier";
const STATE_COOKIE = "stax_oauth_state";
const REDIRECT_COOKIE = "stax_oauth_redirect";

// Only accept same-origin paths the login route stored — defense in depth
// against a stale cookie that somehow holds an absolute URL.
function safeRedirectTarget(raw: string | undefined): string | null {
  if (!raw) return null;
  if (!raw.startsWith("/") || raw.startsWith("//")) return null;
  return raw;
}

interface TokenResponse {
  access_token: string;
  token_type: string;
  expires_in: number;
}

interface UserInfo {
  sub: string;
  name?: string;
  preferred_username?: string;
  picture?: string;
  email?: string;
}

export async function GET(request: NextRequest) {
  const url = new URL(request.url);
  const code = url.searchParams.get("code");
  const state = url.searchParams.get("state");

  const verifier = request.cookies.get(VERIFIER_COOKIE)?.value;
  const expectedState = request.cookies.get(STATE_COOKIE)?.value;

  if (!code || !verifier || !state || state !== expectedState) {
    return NextResponse.redirect(
      `${appUrl}/sign-in?error=invalid_state`,
    );
  }

  const tokenRes = await fetch(`${whopOauthBaseUrl}/oauth/token`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      grant_type: "authorization_code",
      code,
      redirect_uri: `${appUrl}/api/auth/callback`,
      client_id: process.env.WHOP_CLIENT_ID!,
      client_secret: process.env.WHOP_CLIENT_SECRET!,
      code_verifier: verifier,
    }),
  });

  if (!tokenRes.ok) {
    const body = await tokenRes.text();
    console.error("Token exchange failed", tokenRes.status, body);
    const detail = encodeURIComponent(`${tokenRes.status}:${body.slice(0, 500)}`);
    return NextResponse.redirect(
      `${appUrl}/sign-in?error=token_exchange&detail=${detail}`,
    );
  }

  const tokens = (await tokenRes.json()) as TokenResponse;

  const userInfoRes = await fetch(`${whopOauthBaseUrl}/oauth/userinfo`, {
    headers: { Authorization: `Bearer ${tokens.access_token}` },
  });

  if (!userInfoRes.ok) {
    console.error("Userinfo fetch failed", await userInfoRes.text());
    return NextResponse.redirect(
      `${appUrl}/sign-in?error=userinfo`,
    );
  }

  const userInfo = (await userInfoRes.json()) as UserInfo;

  const user = await prisma.user.upsert({
    where: { whopUserId: userInfo.sub },
    create: {
      whopUserId: userInfo.sub,
      email: userInfo.email ?? `${userInfo.sub}@unknown.whop`,
      name: userInfo.name ?? userInfo.preferred_username ?? null,
      avatar: userInfo.picture ?? null,
    },
    update: {
      email: userInfo.email ?? undefined,
      name: userInfo.name ?? userInfo.preferred_username ?? undefined,
      avatar: userInfo.picture ?? undefined,
    },
  });

  const session = await getSession();
  session.userId = user.id;
  session.whopUserId = user.whopUserId;
  session.accessToken = tokens.access_token;
  await session.save();

  const redirectTo =
    safeRedirectTarget(request.cookies.get(REDIRECT_COOKIE)?.value) ?? "/";

  const response = NextResponse.redirect(`${appUrl}${redirectTo}`);
  response.cookies.delete(VERIFIER_COOKIE);
  response.cookies.delete(STATE_COOKIE);
  response.cookies.delete(REDIRECT_COOKIE);
  return response;
}
```

### `src/app/api/auth/logout/route.ts`

POST-only so Next.js's RSC link prefetcher can't sign users out by hovering a logout link.

```ts
import { NextResponse } from "next/server";
import { getSession } from "@/lib/session";
import { appUrl } from "@/lib/whop";

export async function POST() {
  const session = await getSession();
  session.destroy();
  return NextResponse.redirect(
    `${appUrl}/`,
    { status: 303 },
  );
}
```

### Sign-in page

`src/app/sign-in/page.tsx` is a server component that renders a single card with a Stax logo, a heading, and a plain `<a href="/api/auth/login">` (not `<Link>`) styled as a button. Using a plain anchor is intentional — Next.js's RSC prefetch on a `<Link>` to a redirect-issuing route handler triggers a cross-origin fetch to Whop and breaks with CORS.

---

## 6. Seller onboarding

The flow is two-stage in production (create the subaccount, then send the seller to Whop-hosted KYC, which brings them back to `/sell/dashboard`) and one-stage in sandbox (Whop's sandbox auto-approves KYC, so we mark the seller complete immediately). `external_id: user.id` makes `accounts.create` idempotent: a retry after a failed database write gets the same subaccount back instead of a second one.

### `src/app/api/sell/onboard/route.ts`

```ts
import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getSession } from "@/lib/session";
import { generateUsername } from "@/lib/username";
import { appUrl, whop } from "@/lib/whop";

export async function POST() {
  const session = await getSession();
  if (!session.userId) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const user = await prisma.user.findUnique({ where: { id: session.userId } });
  if (!user) {
    return NextResponse.json({ error: "User not found" }, { status: 404 });
  }

  // Idempotent: already a seller → just send them to the dashboard
  const existing = await prisma.sellerProfile.findUnique({
    where: { userId: user.id },
  });
  if (existing) {
    return NextResponse.json({ url: "/sell/dashboard" });
  }

  const isSandbox = process.env.WHOP_SANDBOX === "true";

  try {
    // Create the seller's subaccount. accounts.create has no parent field:
    // the account that owns the API key becomes the parent. external_id is
    // our user ID, so a retried request returns the same subaccount instead
    // of creating a second one.
    const account = await whop.accounts.create({
      email: user.email,
      title: `${user.name ?? user.email}'s Templates`,
      external_id: user.id,
    });

    const username = await generateUsername(
      user.name ?? user.email.split("@")[0],
    );

    if (isSandbox) {
      await prisma.sellerProfile.create({
        data: {
          userId: user.id,
          username,
          whopCompanyId: account.id,
          kycComplete: true,
        },
      });
      return NextResponse.json({ url: "/sell/dashboard" });
    }

    // Production: create the seller in pending KYC state and hand off to
    // Whop's hosted onboarding. Whop sends them back to the dashboard.
    await prisma.sellerProfile.create({
      data: {
        userId: user.id,
        username,
        whopCompanyId: account.id,
        kycComplete: false,
      },
    });

    const accountLink = await whop.accountLinks.create({
      account_id: account.id,
      use_case: "account_onboarding",
      return_url: `${appUrl}/sell/dashboard`,
      refresh_url: `${appUrl}/sell?refresh=true`,
    });

    return NextResponse.json({ url: accountLink.url });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : String(err);
    const status =
      typeof err === "object" && err !== null && "statusCode" in err && typeof err.statusCode === "number"
        ? err.statusCode
        : 500;
    console.error("Seller onboard failed", { status, message });
    return NextResponse.json(
      { error: "Onboarding failed", detail: message.slice(0, 500), status },
      { status: 500 },
    );
  }
}
```

### `/sell` page

Server component. Calls `requireAuth()` then `getSellerProfile(user.id)`. Sellers see a "Welcome back" shortcut to `/sell/dashboard`. Everyone else sees the seller pitch, a `<DemoArt>` picture, and a `<BecomeSellerButton>` client component that POSTs to `/api/sell/onboard` and `window.location.assign(url)` on success.


---

## 7. File uploads (UploadThing two-route pattern)

UploadThing's typed config requires power-of-2 file sizes; that's why everything is 8MB or 16MB rather than a round 10MB / 20MB. Both routes share the same seller-ownership middleware: the upload is rejected unless the signed-in user owns the template the upload is being attached to.

### `src/app/api/uploadthing/core.ts`

```ts
import { createUploadthing, type FileRouter } from "uploadthing/next";
import { UploadThingError } from "uploadthing/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { getSession } from "@/lib/session";

const f = createUploadthing();

const inputSchema = z.object({ templateId: z.string().min(1) });

async function authorizeUpload(templateId: string) {
  const session = await getSession();
  if (!session.userId) throw new UploadThingError("Unauthorized");

  const template = await prisma.template.findUnique({
    where: { id: templateId },
    select: {
      id: true,
      sellerProfile: { select: { userId: true } },
    },
  });
  if (!template) throw new UploadThingError("Template not found");
  if (template.sellerProfile.userId !== session.userId) {
    throw new UploadThingError("You don't own this template");
  }
  return { templateId: template.id, userId: session.userId };
}

export const ourFileRouter = {
  // Public preview images shown on the template detail page
  preview: f({
    image: { maxFileSize: "8MB", maxFileCount: 6 },
  })
    .input(inputSchema)
    .middleware(async ({ input }) => authorizeUpload(input.templateId))
    .onUploadComplete(async ({ metadata, file }) => {
      const count = await prisma.templateFile.count({
        where: { templateId: metadata.templateId, kind: "PREVIEW" },
      });
      const created = await prisma.templateFile.create({
        data: {
          templateId: metadata.templateId,
          kind: "PREVIEW",
          fileName: file.name,
          fileKey: file.key,
          fileUrl: file.ufsUrl,
          fileSize: file.size,
          mimeType: file.type,
          displayOrder: count,
        },
      });
      // First preview image becomes the thumbnail by default
      if (count === 0) {
        await prisma.template.update({
          where: { id: metadata.templateId },
          data: { thumbnailUrl: file.ufsUrl },
        });
      }
      return { fileId: created.id, url: file.ufsUrl };
    }),

  // Post-purchase downloadable files
  downloadable: f({
    pdf: { maxFileSize: "16MB", maxFileCount: 10 },
    image: { maxFileSize: "16MB", maxFileCount: 10 },
    video: { maxFileSize: "16MB", maxFileCount: 5 },
    blob: { maxFileSize: "16MB", maxFileCount: 10 },
  })
    .input(inputSchema)
    .middleware(async ({ input }) => authorizeUpload(input.templateId))
    .onUploadComplete(async ({ metadata, file }) => {
      const count = await prisma.templateFile.count({
        where: { templateId: metadata.templateId, kind: "DOWNLOAD" },
      });
      const created = await prisma.templateFile.create({
        data: {
          templateId: metadata.templateId,
          kind: "DOWNLOAD",
          fileName: file.name,
          fileKey: file.key,
          fileUrl: file.ufsUrl,
          fileSize: file.size,
          mimeType: file.type,
          displayOrder: count,
        },
      });
      return { fileId: created.id, url: file.ufsUrl };
    }),
} satisfies FileRouter;

export type OurFileRouter = typeof ourFileRouter;
```

### `src/app/api/uploadthing/route.ts`

```ts
import { createRouteHandler } from "uploadthing/next";
import { ourFileRouter } from "./core";

export const { GET, POST } = createRouteHandler({
  router: ourFileRouter,
});
```

### `src/lib/uploadthing.ts` — typed React helpers

```ts
import {
  generateReactHelpers,
  generateUploadButton,
  generateUploadDropzone,
} from "@uploadthing/react";

import type { OurFileRouter } from "@/app/api/uploadthing/core";

export const UploadButton = generateUploadButton<OurFileRouter>();
export const UploadDropzone = generateUploadDropzone<OurFileRouter>();
export const { useUploadThing } = generateReactHelpers<OurFileRouter>();
```

### `TemplateFileUploader` component

`src/components/TemplateFileUploader.tsx` is a client component that takes `templateId`, `kind: "preview" | "downloadable"`, the current files, and a `revalidatePath` server-action prop. Renders an `<UploadDropzone>` from `@/lib/uploadthing` with `endpoint={kind}` and `input={{ templateId }}`, plus the existing files in a sortable grid. Deleting a file calls `DELETE /api/sell/templates/[id]/files/[fileId]`. Reordering updates `displayOrder` via a `PATCH` on each file row (kept out of the shortened guide for brevity; the pattern is standard).

### File delete route

`/api/sell/templates/[id]/files/[fileId]` performs an authorized delete (verifies the file's template belongs to the signed-in seller), then if a `PREVIEW` was deleted falls the template's `thumbnailUrl` back to the next preview by `displayOrder` (or `null` if there are no previews left).

---

## 8. Template creation, editing, and publishing

### Create draft

`POST /api/sell/templates` validates with Zod, generates a unique slug via `generateSlug(title)`, creates a `Template` row with `status: DRAFT`, and returns `{ id, slug }`. The seller is then redirected to `/sell/templates/[id]/edit`.

```ts
// src/app/api/sell/templates/route.ts (POST)
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { getSession } from "@/lib/session";
import { generateSlug } from "@/lib/slug";

const createSchema = z.object({
  title: z.string().min(1).max(80),
  description: z.string().max(2000).default(""),
  price: z.number().int().min(0).default(0),
  tool: z.enum([
    "NOTION", "FIGMA", "WEBFLOW", "FRAMER", "CODE",
    "DOCX", "XLSX", "PPTX", "AI_PROMPT", "OTHER",
  ]).default("DOCX"),
  category: z.enum([
    "PRODUCTIVITY", "PROJECT_MANAGEMENT", "LANDING_PAGES", "DASHBOARDS",
    "BRANDING", "DEV_BOILERPLATES", "MARKETING", "FINANCE", "OTHER",
  ]).default("PRODUCTIVITY"),
  deliveryType: z.enum(["FILE_DOWNLOAD", "SHARE_URL"]).default("FILE_DOWNLOAD"),
});

export async function POST(request: NextRequest) {
  const session = await getSession();
  if (!session.userId) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const seller = await prisma.sellerProfile.findUnique({
    where: { userId: session.userId },
  });
  if (!seller) {
    return NextResponse.json({ error: "Not a seller" }, { status: 403 });
  }

  const body = await request.json().catch(() => ({}));
  const parsed = createSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Validation failed", detail: parsed.error.message },
      { status: 400 },
    );
  }

  const slug = await generateSlug(parsed.data.title);
  const template = await prisma.template.create({
    data: {
      sellerProfileId: seller.id,
      title: parsed.data.title,
      slug,
      description: parsed.data.description,
      price: parsed.data.price,
      tool: parsed.data.tool,
      category: parsed.data.category,
      deliveryType: parsed.data.deliveryType,
      status: "DRAFT",
    },
  });

  return NextResponse.json({ id: template.id, slug: template.slug });
}
```

### Edit page

`/sell/templates/[id]/edit` is a server component that loads the owned template + files + (if `whopProductId`) the promo codes from Whop. It renders the editor: a `<TemplateForm>` that PATCHes `/api/sell/templates/[id]` per-field, two `<TemplateFileUploader>` instances (preview / downloadable), an optional Share URL input (visible only when `deliveryType === "SHARE_URL"`), a `<PublishButton>` (or "Unpublish" if already published), `<ArchiveButton>` / `<DeleteButton>` (delete is disabled if the template has purchases), and a `<PromoCodesPanel>` (visible once published).

### Update / delete

`PATCH /api/sell/templates/[id]` validates with a partial Zod schema and updates the matching fields. `DELETE /api/sell/templates/[id]` refuses the delete if there are any purchases — buyers paid for access, so we surface a 409 telling the seller to archive instead.

```ts
// DELETE handler — relevant excerpt
const purchaseCount = await prisma.purchase.count({ where: { templateId: id } });
if (purchaseCount > 0) {
  return NextResponse.json(
    {
      error: `This template has ${purchaseCount} ${purchaseCount === 1 ? "purchase" : "purchases"}. Archive it instead so buyers keep access.`,
      purchaseCount,
    },
    { status: 409 },
  );
}
```

### Archive / unarchive

`POST /api/sell/templates/[id]/archive` sets `status: ARCHIVED` (hidden from the marketplace and from public seller profiles; existing buyers keep their access). `DELETE` on the same route flips it back to `DRAFT` so the seller can republish.

### Publish

The heart of the money flow. Validation first (we surface every problem at once for a one-click fix UX), then:

- **Free templates** (`price === 0`): no Whop calls — just flip `status: PUBLISHED`. The free purchase route handles "buying" them later by creating Purchase rows directly.
- **Paid templates**: create the Whop product on the seller's subaccount via `whop.products.create({ account_id })`, then a checkout configuration with an inline one-time `variant` (`initial_price` and `application_fee_amount` in dollars, `billing_type: "one_time"`, title capped at 30 chars). The variant's `application_fee_amount` is what makes Whop keep our fee on every sale and credit the rest to the seller's subaccount. We store the variant ID (in `whopPlanId`) because every buyer's checkout session is created from it. `redirect_url` (https only) sends buyers who pay through the hosted `purchase_url` to our `/access` route.

```ts
// src/app/api/sell/templates/[id]/publish/route.ts
import { NextRequest, NextResponse } from "next/server";
import { revalidateTag } from "next/cache";
import { prisma } from "@/lib/prisma";
import { getSession } from "@/lib/session";
import { appUrl, whop } from "@/lib/whop";

export async function POST(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  const session = await getSession();
  if (!session.userId) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const template = await prisma.template.findFirst({
    where: { id, sellerProfile: { userId: session.userId } },
    include: {
      sellerProfile: true,
      files: true,
    },
  });
  if (!template) {
    return NextResponse.json({ error: "Template not found" }, { status: 404 });
  }

  // Validation, surface every problem at once
  const issues: string[] = [];
  if (!template.title?.trim()) issues.push("Title is required");
  if (!template.description?.trim()) issues.push("Description is required");
  const previews = template.files.filter((f) => f.kind === "PREVIEW");
  if (previews.length === 0) issues.push("At least one preview image is required");
  if (template.deliveryType === "FILE_DOWNLOAD") {
    const downloads = template.files.filter((f) => f.kind === "DOWNLOAD");
    if (downloads.length === 0) {
      issues.push("File-download templates need at least one downloadable file");
    }
  } else {
    if (!template.shareUrl?.trim()) {
      issues.push("Share-URL templates need a non-empty share URL");
    }
  }
  if (issues.length > 0) {
    return NextResponse.json({ error: "Not ready to publish", issues }, { status: 400 });
  }

  // Free templates skip Whop entirely
  if (template.price === 0) {
    const updated = await prisma.template.update({
      where: { id },
      data: { status: "PUBLISHED" },
    });
    revalidateTag("templates", { expire: 0 });
    revalidateTag(`template:${updated.slug}`, { expire: 0 });
    return NextResponse.json({ ok: true, template: updated });
  }

  const platformFeePercent = parseInt(process.env.PLATFORM_FEE_PERCENT ?? "5", 10);
  const feeAmountCents = Math.round((template.price * platformFeePercent) / 100);

  try {
    // 1. Create the Whop product on the seller's subaccount
    const whopProduct = await whop.products.create({
      account_id: template.sellerProfile.whopCompanyId,
      title: template.title,
      description: template.description,
    });

    // 2. Create a checkout configuration with an inline one-time variant on
    // the seller's subaccount. The charge lands on the subaccount and
    // application_fee_amount is our cut. Whop caps the variant title at 30
    // characters. The product title (shown on the public product page) keeps
    // the full text.
    //
    // This configuration's purchase_url is the hosted fallback link. The
    // detail page creates a fresh configuration for every buyer from the
    // variant ID we store here (see /api/templates/[id]/checkout).
    const returnUrl = `${appUrl}/access?template=${template.slug}`;
    const checkoutConfig = await whop.checkoutConfigurations.create({
      mode: "payment",
      // Whop accepts only https redirect URLs. On http://localhost we leave
      // it out and the hosted checkout ends on Whop's own page.
      ...(returnUrl.startsWith("https://") && { redirect_url: returnUrl }),
      variant: {
        account_id: template.sellerProfile.whopCompanyId,
        product_id: whopProduct.id,
        currency: "usd",
        initial_price: template.price / 100,
        billing_type: "one_time",
        application_fee_amount: feeAmountCents / 100,
        title: template.title.slice(0, 30),
      },
    });

    const updated = await prisma.template.update({
      where: { id },
      data: {
        status: "PUBLISHED",
        whopProductId: whopProduct.id,
        whopPlanId: checkoutConfig.variant?.id ?? null,
        whopCheckoutUrl: checkoutConfig.purchase_url,
      },
    });

    // A newly-published template needs to show up in the catalog and on the
    // detail page right away, so bust both list and per-template caches.
    revalidateTag("templates", { expire: 0 });
    revalidateTag(`template:${updated.slug}`, { expire: 0 });

    return NextResponse.json({ ok: true, template: updated });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : String(err);
    const status =
      typeof err === "object" && err !== null && "statusCode" in err && typeof err.statusCode === "number"
        ? err.statusCode
        : 500;
    console.error("Publish failed", { templateId: id, status, message });
    return NextResponse.json(
      { error: "Publish failed", detail: message.slice(0, 500), status },
      { status: 500 },
    );
  }
}
```

---

## 9. Marketplace and discovery

### Persistent header chrome

Filters live in the sticky header, not on the catalog page itself. Three small client components read the current URL and push the user back to `/templates` with the right querystring.

- **`<HeaderSearch>`** (`src/components/HeaderSearch.tsx`) — the inline search input in the top bar. Uses `useRouter` + `useSearchParams` to seed its value from `?q=` on `/templates`, then `router.push('/templates?q=...')` on submit.
- **`<NavToolBar>`** (`src/components/NavToolBar.tsx`) — horizontal-scrolling tab strip below the brand row with one tab per `Tool` (Notion, Figma, Webflow, Framer, WordPress, Code, Word, Excel, PowerPoint, AI Prompts). The active tab is determined by reading `?tool=` and tinting the tab in that tool's brand color via `--color-tool-*`. Tapping a tab links to `/templates?tool=<TOOL>`, preserving any active `q`.
- **`<NavCategoryBar>`** (`src/components/NavCategoryBar.tsx`) — second sub-nav with one chip per `Category`. Rendered conditionally — only on `/templates` — by checking `usePathname()`. Chips work the same way as the tool tabs (read `?category=`, write it back on click).

The header renders all three components in `Header.tsx` so they stick across page navigations. The `Header` server component itself reads the session and conditionally renders the "Become a seller" / "Seller dashboard" links and the user pill; the search + nav components below it are pure client components.

### `<HomeHeroSearch>` (`src/components/HomeHeroSearch.tsx`)

A bigger version of `<HeaderSearch>` used in the homepage hero only. Same submit handler (pushes to `/templates?q=...`), bigger input. Lives on its own so the homepage `<Header>` and the hero search don't share state.

### `/templates` catalog

Server component. Reads `tool`, `category`, `q`, `page`, and `sort` from `searchParams`, calls `listPublishedTemplates({ tool, category, q, page, sort, pageSize: 12 })`, and renders:

- A left-aligned header: "Marketplace" eyebrow, the active filter as the H1 (`All templates`, `Notion templates`, `Dashboards templates`, etc.), and a single line below combining the result count, the active category sub-filter, and the active `q`.
- An active-query chip (with an `X` to clear) below the header when `?q=` is set.
- A grid of `<TemplateCard>`s (3 cols at `lg`, 2 at `md`, 1 at `sm`).
- A `<Pagination>` strip at the bottom with prev/next + numbered pages, preserving the current querystring.

The tool/category/search filters all live in the persistent header above — this page never renders a filter bar.

Empty states are honest: if a Tool filter is set to a clone-URL tool that's never been populated, show "Be the first seller to publish a [Tool] template" with a CTA to `/sell`.

### `/templates/[slug]` detail

Server component. Calls `getTemplateBySlug(slug)` (returns the template + seller + files + reviews). Computes `avgRating` per request from the included reviews. Renders:

- The preview gallery (first image as hero, the rest as a thumbnail strip).
- Title, seller link, tool badge, category, delivery indicator ("File download" or "Share URL"), price (or "Free").
- Buy button: paid → `<CheckoutModal templateId={…} environment={whopEnvironment} buttonLabel="Get for $X" />`, a client component that asks the checkout route for a session and opens a portal-based modal with Whop Elements inside it. No auth gate. Free → a small form POSTing to `/api/templates/[id]/purchase` (which redirects to `/access`); free templates *do* still require sign-in because there's no Whop checkout to anchor identity to. If the signed-in user already has a Purchase, this is replaced with "View your access". Sellers see "Edit your template" instead of either CTA.
- Reviews summary (avg rating + count) and the most recent reviews.
- A "Leave a review" CTA visible only to buyers who haven't reviewed yet.

### `/sellers/[username]` profile

Server component. Loads the SellerProfile + user (for the avatar) + headline + bio + recent published templates + an aggregated purchase count across the seller's templates. Renders a hero row with the seller's avatar (or an initial-circle placeholder if `user.avatar === null`), the seller name, `@username`, headline, bio, and a horizontal **Templates** / **Sales** counter on the right at every breakpoint. Below the hero, the bio and a grid of their templates using `<TemplateCard>`.

### `<TemplateCard>` (`src/components/TemplateCard.tsx`)

Client/server-neutral. Takes a `TemplateCardSummary`. Renders the thumbnail image via `next/image` (with `fill` + a responsive `sizes` value tuned to the 3-col grid; falls back to a tool-colored placeholder gradient if `thumbnailUrl === null`), a tool badge using `toolByValue(t).cssVar` as inline `backgroundColor`, the title, the seller's username, the avg rating + review count, the price (or "Free"), and a delivery-type micro-pill. Wraps the whole card in a `<Link>` to `/templates/[slug]`.

### Image optimization

Every image source — preview gallery, thumbnails, seller avatars, the homepage Sell-CTA — uses `next/image` rather than raw `<img>`. The exception is the SVG brand icons in `<ToolIcon>`; SVG doesn't benefit from rasterizing through the optimizer. `next.config.ts` whitelists UploadThing's hosts so user-uploaded thumbnails route through Vercel's image optimizer:

```ts
images: {
  remotePatterns: [
    { protocol: "https", hostname: "*.ufs.sh" },  // modern per-app subdomain
    { protocol: "https", hostname: "utfs.io" },   // legacy shared host
  ],
}
```

Above-the-fold hero images use `priority` to skip lazy loading; everything else lazy-loads by default. `fill` is used wherever the parent has `aspect-[16/9]` or `aspect-square`; explicit `width`/`height` is used for fixed-size avatars and chips so the browser can reserve layout space and prevent CLS.

### Cache Components

`next.config.ts` enables Cache Components, Next 16's successor to PPR:

```ts
const nextConfig: NextConfig = {
  cacheComponents: true,
  images: { /* ... */ },
};
```

With this flag on, every page is split into three layers automatically: **static** (prerendered at build time), **cached** (any `'use cache'` function), and **dynamic** (anything that reads session, cookies, headers, `searchParams`, or uncached DB data — must live inside `<Suspense>`). The build output marks each route `◐ (Partial Prerender)`: the chrome paints from the CDN immediately, and the per-request bits stream in.

Concretely:

- **Cached helpers**: `listPublishedTemplates` and `getTemplateBySlug` in `src/lib/templates.ts` carry the `'use cache'` directive, `cacheTag('templates')` plus per-slug variants on the detail helper, and `cacheLife('minutes')` as a floor. Cache keys come from the function arguments automatically, so different filters and pages get separate entries.

- **Mutation routes call `revalidateTag(tag, { expire: 0 })`** so the next render reads fresh data:
  - publish/PATCH/DELETE on `/api/sell/templates/[id]/*` and `archive/*` → `revalidateTag('templates', { expire: 0 })` plus the same call for `template:${slug}`
  - `/api/templates/[id]/reviews` POST/DELETE → same pair (the avg rating on the catalog card needs to refresh too)
  - Note: `updateTag(tag)` only works in Server Actions and throws in Route Handlers, and all of Stax's writes are Route Handlers. In Next 16 `revalidateTag` takes a second argument; `{ expire: 0 }` expires the entry right away.

- **Suspense boundaries**: the `Header` splits its session-aware right nav into a `<Suspense>` so the static brand row and navs paint immediately. The homepage wraps `LatestTemplatesSection` (the cached catalog query, which reads `searchParams`) and `SellCtaIfGuest` (session check) in `<Suspense>` with skeleton fallbacks. Session-gated pages (`/dashboard`, `/sell/*`, `/templates/[slug]/{access,review/new}`, `/access/[receiptId]`, `/sign-in`, `/templates/[slug]`) wrap their bodies in `<Suspense>` with sized skeleton fallbacks.

- **`new Date()` gotcha**: any non-deterministic read inside JSX (like `new Date().getFullYear()` in the footer copyright line) trips Cache Components' prerender check. Hoist these to module-level constants — `const COPYRIGHT_YEAR = new Date().getFullYear()` computes once at build time and updates on each deploy.

---

## 10. Checkout with Whop Elements (no auth gate), webhook, and free-template purchase

Whop runs the actual checkout — card vault, Apple Pay, fraud, taxes — but Whop Elements renders it on **our** page, inside a modal that opens from the Buy button. No sign-in step: the buyer clicks Buy, the modal fetches a checkout session for that template, the buyer pays right there, and Whop sends them to our `/access` route, which forwards to `/access/[paymentId]`. The `payment.succeeded` webhook is the source of truth for the `Purchase` row; the redirect can beat it by a couple of seconds, which is what the access page's polling component handles.

### Checkout session route (`src/app/api/templates/[id]/checkout/route.ts`)

Each Buy click gets its own checkout configuration. The variant created at publish time already holds the price and our application fee, so this route only points a new configuration at it: `account_id` (the seller's subaccount), `variant_id`, `mode: "payment"`, `metadata.template_id` (Whop copies it onto the payment, which is how the webhook finds the template) and `redirect_url` (`/access?template=[slug]`, set only when the app URL is https, because Whop rejects http). It returns the configuration's `id` as `sessionId`, plus the `returnUrl` the Checkout element needs. No sign-in: Whop collects the buyer's email.

```ts
import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { appUrl, whop } from "@/lib/whop";

/**
 * Creates a checkout session for one buyer of a paid template.
 *
 * The variant (price and application fee) was created on the seller's
 * subaccount at publish time. Each buyer gets a fresh checkout
 * configuration for that variant so it can carry our template ID in
 * metadata and send the buyer back to our access page. The detail page
 * mounts the Whop Elements checkout from the returned ID.
 *
 * No sign-in: Whop collects the buyer's email at checkout, and the
 * payment.succeeded webhook creates the Purchase row.
 */
export async function POST(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  const template = await prisma.template.findUnique({
    where: { id },
    select: {
      id: true,
      slug: true,
      status: true,
      price: true,
      whopPlanId: true,
      sellerProfile: { select: { whopCompanyId: true } },
    },
  });
  if (!template || template.status !== "PUBLISHED" || !template.whopPlanId) {
    return NextResponse.json({ error: "Not available" }, { status: 404 });
  }

  // After a normal payment Whop sends the buyer to redirect_url with
  // payment_id appended. It must be https, so on http://localhost we leave
  // it out and the Checkout element's onComplete takes the buyer on.
  const returnUrl = `${appUrl}/access?template=${template.slug}`;

  try {
    const config = await whop.checkoutConfigurations.create({
      account_id: template.sellerProfile.whopCompanyId,
      variant_id: template.whopPlanId,
      mode: "payment",
      ...(returnUrl.startsWith("https://") && { redirect_url: returnUrl }),
      metadata: { template_id: template.id },
    });
    return NextResponse.json({ sessionId: config.id, returnUrl });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : String(err);
    console.error("Checkout session failed", { templateId: id, message });
    return NextResponse.json(
      { error: "Couldn't start checkout", detail: message.slice(0, 500) },
      { status: 502 },
    );
  }
}
```

### `<CheckoutModal>` client component (`src/components/CheckoutModal.tsx`)

Self-contained: renders the Buy trigger button, POSTs to the checkout route on click, and portals the modal onto `document.body`. The server passes `environment` (`"sandbox"` or `"production"`, from `WHOP_SANDBOX`) as a prop, so no `NEXT_PUBLIC_*` variable is needed. Inside, `<WhopElements elements={loadWhop()} environment appearance>` wraps `<Checkout checkoutConfiguration={sessionId} returnUrl onComplete>` and `<CheckoutElement />`. The appearance follows Stax's light or dark mode through `useDarkMode()` and uses the lemon accent. `returnUrl` is where the buyer comes back after a step on another site, such as 3D Secure or a bank page. After a normal payment on https, Whop sends the buyer to the checkout's `redirect_url`; on http localhost there's none, so `onComplete` swaps the modal to a confirmation panel that links to `/access/[paymentId]`.

```tsx
"use client";

import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import Link from "next/link";
import { Checkout, CheckoutElement, WhopElements } from "@whop/elements-react";
import { loadWhop } from "@whop/elements";
import { CheckCircle2, Loader2, ShieldCheck, LockKeyhole, X } from "lucide-react";

import { useDarkMode } from "./ThemeToggle";

interface CheckoutModalProps {
  /** Our Template ID. The server creates a checkout session for it. */
  templateId: string;
  /** "sandbox" or "production", read from WHOP_SANDBOX on the server. */
  environment: "sandbox" | "production";
  /** Button label, e.g. "Buy for $19". The trigger always renders inline; the modal is a portal. */
  buttonLabel: string;
}

type Session = { sessionId: string; returnUrl: string };

/**
 * Whop Elements checkout in a modal. No sign-in: Whop collects the buyer's
 * email and emails the receipt.
 *
 * Opening the modal asks our server for a checkout session (a checkout
 * configuration for the seller's variant, see /api/templates/[id]/checkout)
 * and mounts the Checkout element from it.
 *
 * When the payment completes, Whop sends the tab to the session's
 * redirect_url on an https site. On http://localhost there is no
 * redirect_url, so onComplete swaps the modal to a confirmation panel that
 * links to /access/[paymentId] instead.
 *
 * The payment.succeeded webhook is still the source of truth for the
 * Purchase row. The receipt page polls our database until that row shows up.
 */
export function CheckoutModal({ templateId, environment, buttonLabel }: CheckoutModalProps) {
  const dark = useDarkMode();
  const [open, setOpen] = useState(false);
  const [session, setSession] = useState<Session | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [paymentId, setPaymentId] = useState<string | null>(null);
  // Lock body scroll while modal is open. Restore on close / unmount.
  useEffect(() => {
    if (!open) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = prev;
    };
  }, [open]);

  const handleClose = useCallback(() => {
    setOpen(false);
    // Keep the session and paymentId: reopening shows the same checkout, or
    // the success panel if the buyer already paid.
  }, []);

  // ESC closes. Don't close if we're showing the success state, the buyer
  // should explicitly click through to their downloads.
  useEffect(() => {
    if (!open) return;
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape" && !paymentId) handleClose();
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, paymentId, handleClose]);

  async function handleOpen() {
    setOpen(true);
    if (session) return;
    setError(null);
    try {
      const res = await fetch(`/api/templates/${templateId}/checkout`, { method: "POST" });
      const body = (await res.json().catch(() => ({}))) as Partial<Session> & { error?: string };
      if (!res.ok || !body.sessionId || !body.returnUrl) {
        setError(body.error ?? `Couldn't start checkout (${res.status})`);
        return;
      }
      setSession({ sessionId: body.sessionId, returnUrl: body.returnUrl });
    } catch {
      setError("Couldn't reach the server. Check your connection and try again.");
    }
  }

  return (
    <>
      <button
        type="button"
        onClick={handleOpen}
        className="primary w-full"
      >
        <LockKeyhole size={17} aria-hidden />
        {buttonLabel}
      </button>
      <p className="mt-3 flex items-center justify-center gap-1.5 text-[13px] text-[var(--color-text-secondary)]">
        <ShieldCheck className="h-3.5 w-3.5 text-[var(--color-accent)]" />
        Secure checkout by Whop · No account required
      </p>

      {open
        ? createPortal(
            <Backdrop onClose={paymentId ? undefined : handleClose}>
              <div
                className="checkout-window"
                onClick={(e) => e.stopPropagation()}
              >
                <header className="flex items-center justify-between gap-3 border-b border-[var(--color-border)] py-3 pl-6 pr-3">
                  <h2
                    id="checkout-modal-title"
                    className="flex items-center gap-3 text-2xl font-bold"
                  >
                    <LockKeyhole size={20} aria-hidden />
                    {paymentId ? "Payment confirmed" : "Checkout"}
                  </h2>
                  {!paymentId && (
                    <button
                      type="button"
                      onClick={handleClose}
                      aria-label="Close checkout"
                      className="icon-btn"
                    >
                      <X size={21} />
                    </button>
                  )}
                </header>

                {paymentId ? (
                  <SuccessPanel paymentId={paymentId} />
                ) : error ? (
                  <div role="alert" className="p-6 pb-9">
                    <p className="font-semibold text-[var(--color-error)]">{error}</p>
                    <p className="muted mt-3 text-sm">Close this window and try again.</p>
                  </div>
                ) : !session ? (
                  <LoadingPanel />
                ) : (
                  <div className="min-h-0 overflow-y-auto overscroll-contain p-2">
                    <WhopElements
                      elements={loadWhop()}
                      environment={environment}
                      appearance={{ theme: { appearance: dark ? "dark" : "light", accentColor: "lemon", grayColor: "slate" } }}
                    >
                      <Checkout
                        checkoutConfiguration={session.sessionId}
                        returnUrl={session.returnUrl}
                        onComplete={(completion) => {
                          if (completion.result === "payment") setPaymentId(completion.paymentId);
                        }}
                        fallback={<LoadingPanel />}
                      >
                        <CheckoutElement />
                      </Checkout>
                    </WhopElements>
                  </div>
                )}
              </div>
            </Backdrop>,
            document.body,
          )
        : null}
    </>
  );
}

function LoadingPanel() {
  return (
    <div role="status" className="grid min-h-[min(42dvh,360px)] place-items-center text-sm text-[var(--color-text-secondary)]">
      <span className="inline-flex items-center gap-2">
        <Loader2 className="h-4 w-4 animate-spin" />
        Loading checkout…
      </span>
    </div>
  );
}

function Backdrop({
  children,
  onClose,
}: {
  children: React.ReactNode;
  /** When omitted, the backdrop is non-dismissable (success state). */
  onClose?: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);

  // Native modality keeps Tab inside the checkout, including its iframe.
  useLayoutEffect(() => {
    const node = dialog.current;
    node?.showModal();
    return () => node?.close();
  }, []);

  return (
    <dialog
      ref={dialog}
      className="checkout-dialog"
      aria-labelledby="checkout-modal-title"
      onCancel={(event) => {
        event.preventDefault();
        onClose?.();
      }}
      onClick={onClose}
    >
      {children}
    </dialog>
  );
}

function SuccessPanel({ paymentId }: { paymentId: string }) {
  return (
    <div className="px-6 py-8 text-center">
      <div className="mx-auto grid h-12 w-12 place-items-center rounded-full bg-[var(--color-success)]/15 text-[var(--color-success)]">
        <CheckCircle2 className="h-6 w-6" />
      </div>
      <h3 className="mt-4 font-display text-lg font-semibold text-[var(--color-text-primary)]">
        Thanks for your purchase
      </h3>
      <p className="mt-2 text-sm text-[var(--color-text-secondary)]">
        Your downloads are ready. We&rsquo;ve also emailed you the receipt
        link.
      </p>
      <Link
        href={`/access/${paymentId}`}
        prefetch={false}
        className="primary mt-6 w-full"
      >
        Open your downloads
      </Link>
    </div>
  );
}
```

The trigger button + the modal portal live in the same component, so the template detail page just drops `<CheckoutModal templateId={template.id} environment={whopEnvironment} buttonLabel={`Get for ${formatPrice(template.price)}`} />` into the purchase card. The detail page itself stays a server component.

### `/access` return route (`src/app/access/route.ts`)

Two URLs bring the buyer back here, with different parameters. The checkout configuration's `redirect_url`, after a normal payment, adds `payment_id`, `receipt_id` and `status=success`. The Checkout element's `returnUrl`, after a step on another site, adds `payment` and `status` (`succeeded`, `failed` or `canceled`). Our own `template` parameter survives both. The route only picks the next page: failed or canceled payments go back to the template with `?checkout=failed|canceled`, a valid `pay_...` ID goes to `/access/[paymentId]`, and anything else goes to the template page. Access itself comes from the Purchase row the webhook writes, never from these parameters.

```ts
import { NextRequest, NextResponse } from "next/server";
import { appUrl } from "@/lib/whop";

/**
 * Where Whop sends the buyer back after checkout.
 *
 * Two different URLs land here, with different query parameters:
 *  - The checkout configuration's redirect_url, after a normal payment:
 *    `payment_id`, `receipt_id` and `status=success`.
 *  - The Checkout element's returnUrl, after a step on another site such as
 *    3D Secure or a bank page: `payment` and `status` of `succeeded`,
 *    `failed` or `canceled`.
 *
 * Our own `template` parameter survives both trips. This route only picks
 * the next page. Access itself comes from the Purchase row that the
 * payment.succeeded webhook writes, never from these parameters.
 */
export function GET(request: NextRequest) {
  const params = request.nextUrl.searchParams;
  const paymentId = params.get("payment_id") ?? params.get("payment");
  const status = params.get("status");
  const slug = params.get("template");
  const templatePath = slug ? `/templates/${encodeURIComponent(slug)}` : "/templates";

  if (status === "failed" || status === "canceled") {
    return NextResponse.redirect(`${appUrl}${templatePath}?checkout=${status}`, {
      status: 303,
    });
  }

  if (paymentId && /^pay_[A-Za-z0-9]{4,60}$/.test(paymentId)) {
    return NextResponse.redirect(`${appUrl}/access/${paymentId}`, { status: 303 });
  }

  return NextResponse.redirect(`${appUrl}${templatePath}`, { status: 303 });
}
```

### `/access/[receiptId]` server page

Public, no `requireAuth()`. Looks up the Purchase by `whopPaymentId` (the folder is named `[receiptId]`, but the value is the Whop payment ID, `pay_...`). If the row exists, render the same download UI as `/templates/[slug]/access`. If the webhook hasn't landed yet, render a small client polling component:

```tsx
import { Suspense } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { TemplateDelivery } from "@/components/TemplateDelivery";
import { prisma } from "@/lib/prisma";
import { toolByValue } from "@/constants/categories";
import { ProcessingAccess } from "./ProcessingAccess";

/**
 * Payment-keyed download page. Public, no auth. The URL segment is the
 * Whop payment ID (`pay_...`).
 *
 * Reachable two ways:
 *  1. Right after checkout. Whop sends the buyer to the checkout's
 *     redirect_url (/access?template=...), which forwards here. On
 *     http://localhost there is no redirect_url, and the CheckoutModal
 *     success panel links here instead.
 *  2. From a bookmark, any time later.
 *
 * Identity check: we look up the Purchase by `whopPaymentId`. The
 * `payment.succeeded` webhook creates that row (and upserts a User keyed
 * by `whopUserId` for anonymous buyers), so possession of the payment ID
 * is sufficient — the actual verification happened webhook-side, signed
 * by Whop. Same security model as Stripe receipts or Gumroad download
 * links.
 *
 * Webhook can race the success redirect by a couple seconds. When the
 * Purchase row isn't there yet we render <ProcessingAccess>, which
 * router.refresh()es every 2s until the row appears.
 */
export default function ReceiptAccessPage({
  params,
}: {
  params: Promise<{ receiptId: string }>;
}) {
  return (
    <Suspense fallback={<AccessSkeleton />}>
      <ReceiptAccessContent params={params} />
    </Suspense>
  );
}

function AccessSkeleton() {
  return (
    <main className="page narrow">
      <div className="h-4 w-40 animate-pulse rounded bg-[var(--color-surface-elevated)]" />
      <div className="mt-6 h-10 w-2/3 animate-pulse rounded-lg bg-[var(--color-surface-elevated)]" />
      <div className="mt-8 h-40 animate-pulse rounded-2xl bg-[var(--color-surface-elevated)]" />
    </main>
  );
}

async function ReceiptAccessContent({
  params,
}: {
  params: Promise<{ receiptId: string }>;
}) {
  const { receiptId } = await params;
  // Whop payment IDs are of the shape `pay_XXXXXXX`. Reject obvious garbage
  // up front so we don't even hit the DB on bot traffic.
  if (!/^[A-Za-z0-9_]{6,64}$/.test(receiptId)) notFound();

  const purchase = await prisma.purchase.findFirst({
    where: { whopPaymentId: receiptId },
    include: {
      template: {
        include: {
          sellerProfile: { select: { username: true } },
          files: { orderBy: { displayOrder: "asc" } },
        },
      },
    },
  });

  if (!purchase) {
    // Either the webhook hasn't fired yet (most likely) or this payment
    // never existed. ProcessingAccess polls; if it's still gone after
    // ~30s it shows a "check your email / contact support" fallback.
    return <ProcessingAccess />;
  }

  const template = purchase.template;
  const tool = toolByValue(template.tool);
  const downloadFiles = template.files.filter((f) => f.kind === "DOWNLOAD");

  return (
    <main className="page medium delivery">
      <Link className="back-link" href={`/templates/${template.slug}`} prefetch={false}>
        <ArrowLeft size={16} aria-hidden /> Back to template
      </Link>
      <TemplateDelivery
        template={template}
        tool={tool.label}
        files={downloadFiles}
        date={purchase.createdAt}
        confirmation="Purchase confirmed"
      />
      <section className="delivery-help">
        <h2 className="section-title">Keep your receipt</h2>
        <p className="muted mt-2">
          Bookmark this page to come back later.{" "}
          <Link href="/api/auth/login" className="font-semibold underline underline-offset-4">Sign in with Whop</Link>{" "}
          to see purchases linked to your email.
        </p>
      </section>
    </main>
  );
}
```

The polling component is tiny — it just `router.refresh()`es every 2 seconds (the page is a server component, so each refresh re-runs the Purchase lookup) and degrades to a "still working on it, check your email" panel after ~30 seconds:

```tsx
"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Loader2, MailCheck } from "lucide-react";

/**
 * Webhook race state. The buyer hits this page right after onComplete fires
 * in the checkout modal, but the payment.succeeded webhook can lag the
 * client-side success by a couple seconds (Whop fires it async).
 *
 * We router.refresh() every 2s up to a cap, then degrade to a "check your
 * email" panel. The page is a server component, so a refresh re-runs the
 * Purchase lookup; the moment the row exists the parent renders the
 * download UI instead of this component.
 */
const POLL_MS = 2000;
const MAX_POLLS = 15; // ~30 seconds

export function ProcessingAccess() {
  const router = useRouter();
  const [attempts, setAttempts] = useState(0);
  const [stalled, setStalled] = useState(false);

  useEffect(() => {
    if (stalled) return;
    const id = setTimeout(() => {
      if (attempts + 1 >= MAX_POLLS) {
        setStalled(true);
        return;
      }
      setAttempts((n) => n + 1);
      router.refresh();
    }, POLL_MS);
    return () => clearTimeout(id);
  }, [attempts, stalled, router]);

  return (
    <main className="page narrow">
      <div className="status-panel" role="status">
        {stalled ? (
          <>
            <div className="mx-auto grid h-12 w-12 place-items-center rounded-full bg-[var(--color-accent-subtle)] text-[var(--color-accent)]">
              <MailCheck className="h-6 w-6" />
            </div>
            <h1 className="page-title mt-6">
              Still working on it
            </h1>
            <p className="muted mx-auto mt-4 max-w-md">
              We haven&rsquo;t found this purchase yet. Check your email for a receipt from Whop
              and use the link there, or try again in a moment.
            </p>
            <button
              type="button"
              onClick={() => {
                setStalled(false);
                setAttempts(0);
                router.refresh();
              }}
              className="primary mt-6"
            >
              Try again
            </button>
          </>
        ) : (
          <>
            <div className="mx-auto grid h-12 w-12 place-items-center rounded-full bg-[var(--color-accent-subtle)] text-[var(--color-accent)]">
              <Loader2 className="h-6 w-6 animate-spin" />
            </div>
            <h1 className="page-title mt-6">
              Finalizing your purchase
            </h1>
            <p className="muted mx-auto mt-4 max-w-md">
              Keep this tab open while we confirm your payment.
            </p>
          </>
        )}
      </div>
    </main>
  );
}
```

Security model: the payment ID in the URL is the bearer token. Possession of the URL grants the download — same shape as Stripe receipt URLs, Gumroad post-purchase pages, or any "anyone with the link" model. Whop's payment IDs are unguessable, the URL is delivered exclusively to the buyer (through the checkout redirect, or the success panel on localhost), and the upstream `payment.succeeded` signature check is what proved this payment really happened.

> `template.whopCheckoutUrl` is still stored in the DB (we set it in the publish route) and works as a public share link or a "view checkout on Whop" fallback. The buyer flow doesn't use it. A payment made through it carries no `template_id` metadata, so the webhook falls back to matching `variant_id` against `whopPlanId`.

### Webhook handler — the load-bearing piece for anonymous checkouts

Two things matter here. First, idempotency: dedupe on the Whop event ID via a `WebhookEvent` table (Whop retries non-200 responses, sometimes hours apart). Second, **upsert the User by `whopUserId`, don't `findUnique`**. A guest buyer who paid without ever signing in to Stax doesn't have a User row yet; the webhook creates it on the fly using the buyer's Whop identity. If that buyer later OAuths into Stax, the callback matches by `whopUserId` and the existing User row (plus their Purchase) belongs to them automatically — no migration step, no orphan rows.

### `src/app/api/webhooks/whop/route.ts`

```ts
import type { NextRequest } from "next/server";
import { unwrapWebhook } from "@whop/sdk/helpers";
import { Prisma } from "@/generated/prisma/client";
import { prisma } from "@/lib/prisma";
import { webhookSecret } from "@/lib/whop";

type WebhookEvent = {
  id: string;
  type: string;
  data: Record<string, unknown>;
};
type PaymentData = WebhookEvent["data"];

// Depending on the webhook's API version, Whop sends the payment with nested
// objects (plan.id) and plain numbers, with flat IDs (plan_id) and money
// objects ({ amount: "9.99" }), or, from API version 2026-10-27-2, with
// variant_id instead of plan_id. These helpers read every shape.
function str(value: unknown): string | undefined {
  return typeof value === "string" && value !== "" ? value : undefined;
}

function field(value: unknown, key: string): unknown {
  return value && typeof value === "object"
    ? (value as Record<string, unknown>)[key]
    : undefined;
}

function dollars(value: unknown): number | undefined {
  if (typeof value === "number") return value;
  const amount = Number(field(value, "amount"));
  return Number.isFinite(amount) ? amount : undefined;
}

/**
 * Whop webhook handler.
 *
 * Configured on the platform account with "Subaccount events" turned on
 * (child_resource_events in the API), so payments on sellers' subaccounts
 * fire here too. Direct charges land on the subaccount, so without it this
 * route never hears about a sale.
 *
 * Returns 200 even on internal failures so Whop doesn't retry forever.
 * We log errors for offline inspection. Signature failures still 401.
 */
export async function POST(request: NextRequest) {
  const bodyText = await request.text();
  const headers = Object.fromEntries(request.headers);

  let event: WebhookEvent;
  try {
    event = unwrapWebhook<WebhookEvent>(bodyText, { headers, key: webhookSecret });
  } catch (err) {
    console.error("Webhook signature verification failed", err);
    return new Response("Invalid signature", { status: 401 });
  }

  // Idempotency: try to insert the event ID. If it already exists we've
  // processed this delivery before and can short-circuit.
  try {
    await prisma.webhookEvent.create({ data: { id: event.id } });
  } catch (err) {
    if (
      err instanceof Prisma.PrismaClientKnownRequestError &&
      err.code === "P2002"
    ) {
      return new Response("Already processed", { status: 200 });
    }
    console.error("Webhook event idempotency insert failed", err);
    return new Response("OK", { status: 200 });
  }

  try {
    if (event.type === "payment.succeeded") {
      await handlePaymentSucceeded(event.data);
    }
    // All other event types are subscribed but unhandled for now.
    // Returning 200 stops Whop's retries.
  } catch (err) {
    console.error("Webhook handler error", { type: event.type, err });
  }

  return new Response("OK", { status: 200 });
}

async function handlePaymentSucceeded(payment: PaymentData) {
  const paymentId = str(payment.id);
  // Payments read with API version 2026-10-27-2 or later carry variant_id.
  // Older webhook versions send plan_id or a nested plan. Reading only
  // plan_id would answer 200 and silently record nothing.
  const variantId =
    str(payment.variant_id) ?? str(payment.plan_id) ?? str(field(payment.plan, "id"));
  // The checkout session copies our metadata onto the payment.
  const templateId = str(field(payment.metadata, "template_id"));
  const whopUserId = str(field(payment.user, "id")) ?? str(payment.user_id);

  if (!paymentId || (!variantId && !templateId) || !whopUserId) {
    console.warn("payment.succeeded missing variant or user", {
      paymentId,
      variantId,
      templateId,
      userId: whopUserId,
    });
    return;
  }

  // Find the Template by the template ID in the payment's metadata, or by
  // the variant ID we stored at publish time (hosted checkout links carry
  // no metadata of ours).
  const template = await prisma.template.findFirst({
    where: templateId ? { id: templateId } : { whopPlanId: variantId },
    select: { id: true, whopPlanId: true },
  });
  if (!template || (variantId && template.whopPlanId !== variantId)) {
    console.warn("payment.succeeded for unknown template", { variantId, templateId });
    return;
  }

  // Match the buyer to a local User (or create one). The Whop checkout
  // collects the buyer's Whop identity, so the payment's user ID maps 1:1
  // to our User.whopUserId for buyers who've signed in to Stax. If they
  // haven't, we still create a User row so the purchase isn't lost. The
  // legacy payload carries the email on user, the current one on
  // customer_email.
  const email = str(field(payment.user, "email")) ?? str(payment.customer_email);
  const name = str(field(payment.user, "name"));

  const user = await prisma.user.upsert({
    where: { whopUserId },
    create: {
      whopUserId,
      email: email ?? `${whopUserId}@unknown.whop`,
      name: name ?? str(field(payment.user, "username")) ?? null,
    },
    update: {
      ...(email && { email }),
      ...(name && { name }),
    },
  });

  // Whop sends amounts in dollars. We store cents.
  const pricePaidCents = Math.round(
    (dollars(payment.subtotal) ?? dollars(payment.total) ?? 0) * 100,
  );

  await prisma.purchase.upsert({
    where: {
      userId_templateId: { userId: user.id, templateId: template.id },
    },
    create: {
      userId: user.id,
      templateId: template.id,
      whopPaymentId: paymentId,
      pricePaid: pricePaidCents,
    },
    update: {
      whopPaymentId: paymentId,
      pricePaid: pricePaidCents,
    },
  });
}
```

### `src/app/api/templates/[id]/purchase/route.ts` — free-template direct path

Free templates skip Whop entirely. The POST creates a Purchase row keyed on `(userId, templateId)` and redirects the buyer to `/templates/[slug]/access`.

```ts
import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getSession } from "@/lib/session";
import { appUrl } from "@/lib/whop";

export async function POST(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  const session = await getSession();
  if (!session.userId) {
    return NextResponse.redirect(`${appUrl}/sign-in`, { status: 303 });
  }

  const template = await prisma.template.findUnique({
    where: { id },
    select: { id: true, slug: true, status: true, price: true },
  });
  if (!template || template.status !== "PUBLISHED") {
    return NextResponse.json({ error: "Not available" }, { status: 404 });
  }
  if (template.price !== 0) {
    return NextResponse.json(
      { error: "Paid templates must go through Whop checkout" },
      { status: 400 },
    );
  }

  // Idempotent: upsert one purchase per (user, template)
  await prisma.purchase.upsert({
    where: { userId_templateId: { userId: session.userId, templateId: template.id } },
    create: { userId: session.userId, templateId: template.id, pricePaid: 0 },
    update: {},
  });

  return NextResponse.redirect(`${appUrl}/templates/${template.slug}/access`, { status: 303 });
}
```

---

## 11. Access page and reviews

### Two access paths

Stax has two routes that render essentially the same download UI but gate on different things:

- **`/templates/[slug]/access`** — for signed-in buyers. Calls `requireAuth()`, loads the template + files, checks for a Purchase keyed on `(session.userId, templateId)`. If missing, redirects back to `/templates/[slug]`. This is the route the buyer dashboard links to and the route a returning logged-in user hits.
- **`/access/[receiptId]`** — for anyone with the payment-keyed URL (see § 10). Public, no auth. Looks up the Purchase by `whopPaymentId`. Same download UI underneath, plus a small "sign in to claim this purchase to your library" prompt at the bottom for guests.

Either route renders:

- `deliveryType === "FILE_DOWNLOAD"` → a list of download links, each `<a href={file.fileUrl} download={file.fileName}>` rendered with file size + mimetype + an icon.
- `deliveryType === "SHARE_URL"` → a single "Open template" CTA `<a href={template.shareUrl}>` plus a copy-to-clipboard button. Optionally a `template.content` block with any seller-provided post-purchase instructions.

The slug-based access page also shows a "Leave a review" CTA if the buyer hasn't already reviewed. The payment-keyed page doesn't — reviews are gated on both purchase ownership *and* a Stax account.

### Review API

```ts
// src/app/api/templates/[id]/reviews/route.ts
import { NextRequest, NextResponse } from "next/server";
import { revalidateTag } from "next/cache";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { getSession } from "@/lib/session";

const reviewSchema = z.object({
  stars: z.number().int().min(1).max(5),
  title: z.string().max(80).nullable().optional(),
  body: z.string().max(2000).nullable().optional(),
});

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id: templateId } = await params;

  const session = await getSession();
  if (!session.userId) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  // Purchase-gate the review write, only buyers can review
  const purchase = await prisma.purchase.findUnique({
    where: { userId_templateId: { userId: session.userId, templateId } },
    select: { id: true },
  });
  if (!purchase) {
    return NextResponse.json(
      { error: "Only buyers can review this template" },
      { status: 403 },
    );
  }

  // Sellers can't review their own template
  const template = await prisma.template.findUnique({
    where: { id: templateId },
    select: { id: true, slug: true, sellerProfile: { select: { userId: true } } },
  });
  if (!template) {
    return NextResponse.json({ error: "Template not found" }, { status: 404 });
  }
  if (template.sellerProfile.userId === session.userId) {
    return NextResponse.json(
      { error: "Sellers can't review their own template" },
      { status: 403 },
    );
  }

  const body = await request.json().catch(() => ({}));
  const parsed = reviewSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Validation failed", detail: parsed.error.message },
      { status: 400 },
    );
  }

  const review = await prisma.review.upsert({
    where: { userId_templateId: { userId: session.userId, templateId } },
    create: {
      userId: session.userId,
      templateId,
      stars: parsed.data.stars,
      title: parsed.data.title ?? null,
      body: parsed.data.body ?? null,
    },
    update: {
      stars: parsed.data.stars,
      title: parsed.data.title ?? null,
      body: parsed.data.body ?? null,
    },
  });

  // Avg rating + review count are shown on the catalog card and the detail
  // page, so a new or edited review needs to bust both.
  revalidateTag("templates", { expire: 0 });
  revalidateTag(`template:${template.slug}`, { expire: 0 });

  return NextResponse.json({ ok: true, review });
}

export async function DELETE(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id: templateId } = await params;
  const session = await getSession();
  if (!session.userId) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const review = await prisma.review.findUnique({
    where: { userId_templateId: { userId: session.userId, templateId } },
    select: { id: true, template: { select: { slug: true } } },
  });
  if (!review) {
    return NextResponse.json({ error: "Review not found" }, { status: 404 });
  }

  await prisma.review.delete({ where: { id: review.id } });
  revalidateTag("templates", { expire: 0 });
  revalidateTag(`template:${review.template.slug}`, { expire: 0 });
  return NextResponse.json({ ok: true });
}
```

### Review form

`/templates/[slug]/review/new` is a server component that purchase-gates the page (same logic as the API), then renders a `<ReviewForm>` client component: a 5-star picker, optional title input, optional body textarea, submit button. The form POSTs to `/api/templates/[id]/reviews` and redirects to `/templates/[slug]` on success. If the buyer already has a review, the form is prefilled with their existing values (the API upserts).

---

## 12. Seller dashboard, promo codes, payouts

### `/sell/dashboard`

Server component. Calls `requireSeller()` → `{ user, seller }`. Loads in parallel: the seller's templates with `_count.purchases`, the sum of `Purchase.pricePaid` across all of them (split into gross / fee / net using `PLATFORM_FEE_PERCENT`), and the recent 5 purchases for an activity feed. Renders:

- Earnings stats card (gross, platform fee, net).
- "Manage payouts" button (`<PayoutsButton>` client component, POSTs to `/api/sell/payouts` and `window.location.assign(url)` on the returned hosted-portal URL).
- Templates table: title, status, price, purchase count, edit/archive/delete actions.
- Recent purchases activity feed.
- A bio editor (PATCH to `/api/sell/profile` if you choose to expose that route — Stax keeps profile editing on a separate `/sell/profile` page).

### Payouts portal route

```ts
// src/app/api/sell/payouts/route.ts
import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getSession } from "@/lib/session";
import { appUrl, whop } from "@/lib/whop";

export async function POST() {
  const session = await getSession();
  if (!session.userId) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const seller = await prisma.sellerProfile.findUnique({
    where: { userId: session.userId },
  });
  if (!seller) {
    return NextResponse.json({ error: "Not a seller" }, { status: 403 });
  }

  try {
    const accountLink = await whop.accountLinks.create({
      account_id: seller.whopCompanyId,
      use_case: "payouts_portal",
      return_url: `${appUrl}/sell/dashboard`,
      refresh_url: `${appUrl}/sell/dashboard?refresh=true`,
    });
    return NextResponse.json({ url: accountLink.url });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : String(err);
    console.error("Payouts portal link failed", { message });
    return NextResponse.json(
      { error: "Couldn't generate payouts link", detail: message.slice(0, 500) },
      { status: 500 },
    );
  }
}
```

### Promo codes routes

The list / create / delete endpoints proxy straight to `whop.promoCodes`. Stax doesn't mirror promo codes in its own DB — Whop is the source of truth. Two validation rules sit in the create route: percentage discounts must be < 100 (a 100%-off code on a paid plan would break `application_fee_amount` math, since the fee can't exceed the total — sellers who want free distribution should set the template's price to $0 instead), and duplicate-code collisions get rephrased as a clean 409 by substring-matching Whop's error message.

```ts
// src/app/api/sell/templates/[id]/promo-codes/route.ts
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { getSession } from "@/lib/session";
import { whop } from "@/lib/whop";

const createSchema = z.object({
  code: z
    .string()
    .min(3)
    .max(40)
    .regex(/^[A-Z0-9_-]+$/i, "Use letters, numbers, hyphen, or underscore only"),
  promoType: z.enum(["percentage", "flat_amount"]),
  amountOff: z.number().positive(),
  expiresAt: z.string().datetime().nullable().optional(),
  stock: z.number().int().positive().nullable().optional(),
  onePerCustomer: z.boolean().default(true),
});

async function loadOwnedTemplate(id: string, userId: string) {
  return prisma.template.findFirst({
    where: { id, sellerProfile: { userId } },
    include: { sellerProfile: { select: { whopCompanyId: true } } },
  });
}

export async function GET(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  const session = await getSession();
  if (!session.userId) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const template = await loadOwnedTemplate(id, session.userId);
  if (!template) {
    return NextResponse.json({ error: "Template not found" }, { status: 404 });
  }
  if (!template.whopProductId) {
    return NextResponse.json({ codes: [] });
  }

  try {
    const codes = [];
    for await (const code of await whop.promoCodes.list({
      account_id: template.sellerProfile.whopCompanyId,
      product_ids: [template.whopProductId],
    })) {
      codes.push(code);
      if (codes.length >= 50) break;
    }
    return NextResponse.json({ codes });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : String(err);
    console.error("Promo code list failed", { templateId: id, message });
    return NextResponse.json(
      { error: "Couldn't load promo codes", detail: message.slice(0, 500) },
      { status: 500 },
    );
  }
}

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  const session = await getSession();
  if (!session.userId) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const template = await loadOwnedTemplate(id, session.userId);
  if (!template) {
    return NextResponse.json({ error: "Template not found" }, { status: 404 });
  }
  if (!template.whopProductId) {
    return NextResponse.json(
      { error: "Publish the template before issuing codes" },
      { status: 400 },
    );
  }

  const body = await request.json().catch(() => ({}));
  const parsed = createSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Validation failed", detail: parsed.error.message },
      { status: 400 },
    );
  }
  const input = parsed.data;

  // 100%-off codes break the application_fee_amount math (the platform fee
  // can't exceed the total). Free distribution should use the free-template
  // path (price = 0 + Get for free), not a 100% code on a paid plan.
  if (input.promoType === "percentage" && input.amountOff >= 100) {
    return NextResponse.json(
      {
        error:
          "100%-off codes can't be applied to paid templates because of the platform fee. Set the template's price to $0 instead.",
      },
      { status: 400 },
    );
  }
  if (input.promoType === "percentage" && input.amountOff > 100) {
    return NextResponse.json(
      { error: "Percentage discount can't exceed 100" },
      { status: 400 },
    );
  }

  const normalizedCode = input.code.toUpperCase();

  try {
    const created = await whop.promoCodes.create({
      account_id: template.sellerProfile.whopCompanyId,
      product_id: template.whopProductId,
      code: normalizedCode,
      promo_type: input.promoType,
      amount_off: input.amountOff,
      base_currency: "usd",
      new_users_only: false,
      promo_duration_months: 1,
      expires_at: input.expiresAt ?? null,
      stock: input.stock ?? null,
      unlimited_stock: input.stock == null,
      one_per_customer: input.onePerCustomer,
    });
    return NextResponse.json({ code: created });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : String(err);
    const status =
      typeof err === "object" && err !== null && "statusCode" in err && typeof err.statusCode === "number"
        ? err.statusCode
        : 500;

    // Detect "code already exists" from Whop's response. The SDK throws on
    // 4xx with the API's message embedded in `err.message`. Whop's exact
    // wording can vary (e.g. "code is already in use", "code has already
    // been taken"), so we substring-match a few common forms.
    const lc = message.toLowerCase();
    const isDuplicate =
      status === 409 ||
      status === 422 ||
      lc.includes("already") ||
      lc.includes("duplicate") ||
      lc.includes("taken") ||
      lc.includes("in use");

    if (isDuplicate) {
      return NextResponse.json(
        {
          error: `A promo code "${normalizedCode}" already exists. Pick a different code.`,
        },
        { status: 409 },
      );
    }

    // Other 4xx errors from Whop: surface the raw message, usually
    // helpful (e.g. "amount_off must be greater than 0").
    if (status >= 400 && status < 500) {
      return NextResponse.json(
        { error: message.slice(0, 500) },
        { status },
      );
    }

    console.error("Promo code create failed", { templateId: id, status, message });
    return NextResponse.json(
      { error: "Couldn't create promo code", detail: message.slice(0, 500) },
      { status: 500 },
    );
  }
}
```

The DELETE endpoint has to do an extra ownership check that's easy to miss: the platform's Account API key can delete a promo code on any seller's subaccount, so verifying "this seller owns the template at `[id]`" is not enough — we must also verify "the `[codeId]` actually belongs to that template's product." Without it, an authenticated seller could pass any `codeId` in the URL and archive promo codes belonging to other sellers' templates.

```ts
// src/app/api/sell/templates/[id]/promo-codes/[codeId]/route.ts
import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getSession } from "@/lib/session";
import { whop } from "@/lib/whop";

export async function DELETE(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string; codeId: string }> },
) {
  const { id, codeId } = await params;
  const session = await getSession();
  if (!session.userId) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const template = await prisma.template.findFirst({
    where: { id, sellerProfile: { userId: session.userId } },
    include: { sellerProfile: { select: { whopCompanyId: true } } },
  });
  if (!template) {
    return NextResponse.json({ error: "Template not found" }, { status: 404 });
  }
  if (!template.whopProductId) {
    return NextResponse.json({ error: "Promo code not found" }, { status: 404 });
  }

  // Defense in depth: the platform's Account API key can delete any promo
  // code on any subaccount. Without this check, an authenticated
  // seller could pass any codeId in the URL and archive promo codes
  // belonging to other sellers' templates. Verify the codeId actually
  // belongs to this template's product before deleting.
  let belongsToTemplate = false;
  try {
    for await (const code of await whop.promoCodes.list({
      account_id: template.sellerProfile.whopCompanyId,
      product_ids: [template.whopProductId],
    })) {
      if (code.id === codeId) {
        belongsToTemplate = true;
        break;
      }
    }
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : String(err);
    console.error("Promo code ownership check failed", { codeId, message });
    return NextResponse.json(
      { error: "Couldn't verify promo code", detail: message.slice(0, 500) },
      { status: 500 },
    );
  }

  if (!belongsToTemplate) {
    return NextResponse.json({ error: "Promo code not found" }, { status: 404 });
  }

  try {
    await whop.promoCodes.delete({ id: codeId });
    return NextResponse.json({ ok: true });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : String(err);
    console.error("Promo code archive failed", { codeId, message });
    return NextResponse.json(
      { error: "Couldn't archive promo code", detail: message.slice(0, 500) },
      { status: 500 },
    );
  }
}
```

### `<PromoCodesPanel>` UI

Client component embedded in the seller's template edit page. On mount it GETs `/api/sell/templates/[id]/promo-codes` and renders the active codes as a table (code, type, amount off, stock, expiry, delete button). The form below the table has fields for `code`, `promoType` (radio), `amountOff` (number), optional `expiresAt`, optional `stock`, and a `onePerCustomer` toggle. Submitting POSTs to the same endpoint and prepends the result to the list. Errors are surfaced inline.

---

## 13. Going to production

The Stax tutorial stays in sandbox throughout development. The production switch is article-only — no code changes are needed.

1. At `whop.com` (production), create the platform whop and the OAuth app. Copy the Client ID and Client Secret, and set the redirect URI to the production `NEXT_PUBLIC_APP_URL` + `/api/auth/callback`.
2. Developer → Account API keys on the production platform account → create a key with the same permissions as in sandbox (including `company:balance:read`), copy to `WHOP_API_KEY`.
3. Developer → Webhooks → create the webhook on the production platform account pointing to `https://your-app.vercel.app/api/webhooks/whop`. Subscribe to `payment.succeeded`, turn on "Subaccount events", and copy the new signing secret to `WHOP_WEBHOOK_SECRET`.
4. Drop or unset `WHOP_SANDBOX` so `lib/whop.ts` passes `WhopEnvironment.Production` (`api.whop.com/api/v1`) and the checkout modal loads Elements in production.
5. Real KYC: the first seller to sign up after the switch is sent to Whop's hosted onboarding because `WHOP_SANDBOX` is no longer set, completes real KYC there, and comes back to `/sell/dashboard`.
6. Confirm with a real first payment (real card) and check the Vercel runtime logs for the `payment.succeeded` webhook delivery.

---

## 14. Whop SDK and integration gotchas

1. **One API key, with the right permissions.** `WHOP_API_KEY` is the platform account's Account API key (Developer → Account API keys). It needs `company:create_child`, `access_pass:create`, `checkout_configuration:create`, `plan:create`, `promo_code:create`, `promo_code:delete` and `company:balance:read`. Account links (onboarding and the payout portal) fail with a 400 without `company:balance:read`.

2. **Sandbox is `environment: WhopEnvironment.Sandbox`.** SDK 2.x reads no env vars by itself, and the old 0.0.x `baseURL` option is a compile error (plain JS silently ignores it). Without `environment`, every SDK call hits production with a sandbox key and 401s. `lib/whop.ts` passes `WhopEnvironment.Sandbox` when `WHOP_SANDBOX=true`. OAuth flows keep working in this state because they bypass the SDK and use manual fetch against `whopOauthBaseUrl`.

3. **OAuth requires PKCE + state + nonce + `client_secret` in the token body.** The PKCE verifier lives in a separate httpOnly cookie (`maxAge: 60 * 10`), not in the iron-session cookie — `NextResponse.redirect` plus a freshly written session cookie can drop session cookies on the cross-domain hop. The `nonce` is required because the scope includes `openid`. The `client_secret` is required in the token exchange body despite Whop's own docs example omitting it.

4. **Token exchange body must be `application/json`.** `application/x-www-form-urlencoded` returns 400.

5. **Pass the raw webhook secret.** `unwrapWebhook(bodyText, { headers, key: webhookSecret })` from `@whop/sdk/helpers` takes the `ws_` secret as is and base64-encodes it internally. The 0.0.x habit of `Buffer.from(secret).toString("base64")` now fails every signature check.

6. **`unwrapWebhook` takes raw text and a plain headers object.** Call `request.text()` first; `request.json()` consumes the stream and breaks HMAC. Convert headers with `Object.fromEntries(request.headers)`.

7. **Webhook event names are dotted, not underscored.** The Whop dashboard webhook UI lists `payment_succeeded`; the payload arrives as `payment.succeeded`. `event.type === "payment.succeeded"`.

8. **Webhook location: the platform account, with "Subaccount events" turned on.** One webhook on the platform account receives `payment.succeeded` for payments on every seller's subaccount. No app-level webhook is needed.

9. **Idempotency: dedupe by `event.id`.** Insert into a `WebhookEvent` table with the event ID as primary key; catch the unique violation (`Prisma.PrismaClientKnownRequestError` code `P2002`) and short-circuit. Don't compute idempotency from payment ID alone — Whop retries the same delivery, not just the same payment.

10. **`application_fee_amount` lives on the inline `variant` of `checkoutConfigurations.create`.** Variant prices and fees are in **dollars** (numbers), not cents. Stax stores cents internally and divides by 100 right before the SDK call. The fee must be more than 0 and less than the price.

11. **Variant titles are capped at 30 chars.** The product title (`products.create({ title })`) is shown on the public product page and can be the full template title. The variant title (`variant.title`) is what appears on the checkout summary line — truncate to 30 chars to avoid a 422 from Whop.

12. **`redirect_url` is where buyers land, and it must be https.** After a normal payment Whop sends the buyer to the checkout configuration's `redirect_url` with `payment_id` and `status=success`. Stax points it at `/access?template=[slug]`, and the `/access` route forwards to `/access/[paymentId]`. Without it, new buyers end up on Whop instead of your site. On http localhost Stax leaves it out, and the modal's `onComplete` shows a confirmation panel instead.

13. **Create a checkout configuration per buyer, not per template.** The publish-time configuration only creates the variant (price + fee). Each Buy click creates a fresh configuration with `account_id`, `variant_id`, `metadata.template_id` and `redirect_url`, and the modal mounts Elements with its `id` as `checkoutConfiguration`. Whop copies the metadata onto the payment, which is how the webhook finds the template.

14. **The Elements `environment` must match the API environment.** A sandbox checkout configuration doesn't load in production Elements, and vice versa. Read `WHOP_SANDBOX` on the server and pass `"sandbox"` or `"production"` to the client component — no `NEXT_PUBLIC_WHOP_SANDBOX` needed. `returnUrl` on `<Checkout>` is still required: it's where the buyer comes back after 3D Secure or a bank page, with `payment` and `status` parameters.

15. **100%-off promo codes break paid plans.** The application fee can't exceed the total. Free distribution should use the free-template path (price = 0, direct purchase route), not a 100% percentage code on a paid plan. The promo-codes POST validates and rejects this explicitly.

16. **Promo code DELETE requires explicit ownership verification.** `whop.promoCodes.delete({ id: codeId })` succeeds against any promo code on the platform because the platform's Account API key reaches every seller's subaccount. Verifying "this seller owns the template at `[id]`" is not enough — the route also has to verify the `codeId` actually belongs to that template's product (list codes for the company filtered by `product_id`, search for `codeId`, 404 if missing). Skipping this check lets one seller archive another seller's codes.

17. **`whop.accounts.create({ email, title, external_id })` creates the seller's subaccount.** It has no parent field: the account that owns the API key becomes the parent. `external_id` makes a retry return the same subaccount. The resulting `id` (`biz_...`) is the `account_id` every later call (`accountLinks.create`, `products.create`, `checkoutConfigurations.create`, `promoCodes.*`) keys off. Store it as `SellerProfile.whopCompanyId`.

18. **`whop.accountLinks.create` requires HTTPS** for `return_url` and `refresh_url`, and the `company:balance:read` permission. Vercel preview deploys work; localhost doesn't. The `use_case` is `"account_onboarding"` for KYC and `"payouts_portal"` for the withdraw flow.

19. **`<Link>` RSC prefetch on a route handler that issues a cross-origin redirect triggers CORS errors.** The sign-in CTA must be a plain `<a href>`, not `<Link>`. Add `prefetch={false}` to any other links that point at redirect-issuing routes.

20. **Vercel UI silently keeps leading/trailing whitespace on paste.** A leading tab in `NEXT_PUBLIC_APP_URL` shows up as `%09` in the OAuth redirect URI and breaks the exact-match check on Whop's authorize endpoint. Same goes for the webhook secret — a trailing newline 401s every signature verification. Stax trims every Whop credential and the app URL inside `lib/whop.ts` as defense in depth.

21. **Prisma 7 schema cannot include `url` in the datasource block.** Use `prisma.config.ts` to inject the URL at runtime, and leave the datasource as just `{ provider = "postgresql" }`. The `prisma db push` CLI flag `--skip-generate` was also removed in Prisma 7; drop it from the build command.

22. **Vercel marks `DATABASE_URL_UNPOOLED` Sensitive by default.** `vercel env pull` writes it as `""` in `.env.local`. Stax's `prisma.config.ts` falls back to `DATABASE_URL` (pooled) or a placeholder so local `prisma generate` keeps working; real DB operations on Vercel use the injected value at build time.

23. **`Purchase.whopPaymentId` is nullable.** The free-template direct path writes Purchase rows without a Whop payment, and the webhook upsert fills it in for paid purchases. Don't make it `@unique` — multiple free purchases by different users on the same template all have a null `whopPaymentId`, and a unique constraint would block them.

24. **Payments carry `variant_id`, not `plan_id`.** From API version 2026-10-27-2 (SDK 2.8.1 sends 2026-11-13-1) the payment names its price `variant_id`. A handler that reads only `plan_id` answers 200 and silently records nothing. Stax reads `variant_id` first and falls back to `plan_id` and a nested `plan` for older webhook versions.

25. **SDK 2.x errors carry `statusCode`, not `status`.** The routes read `err.statusCode` to pass Whop's 4xx responses through.
