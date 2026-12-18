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
