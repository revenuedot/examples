// RevenueDot: open-source, self-hostable alternative to RevenueCat. Same SDK API.
// This file: the three server-side pieces of a web-to-app sale: the purchase link URL, the redemption link the
// success page gets back, and the entitlement check with a secret key. Only server code imports it.
// Docs: https://revenuedot.app/docs/guides/web-billing   Migrate from RevenueCat: https://revenuedot.app/docs/migrate

/**
 * The hosted checkout for one offering, with the buyer's details as query parameters
 * (https://revenuedot.app/docs/guides/purchase-links#query-parameters).
 * With an app user id the purchase goes straight to that customer; without one the buyer gets a redemption link.
 */
export function purchaseLinkUrl(linkUrl: string, buyer: { appUserId?: string | null; email?: string | null }): string {
  const url = new URL(linkUrl);
  if (buyer.appUserId) url.searchParams.set("app_user_id", buyer.appUserId);
  if (buyer.email) url.searchParams.set("email", buyer.email);
  return url.toString();
}

/** Tokens are `rdrt_` and 43 URL-safe characters. */
const TOKEN = /^rdrt_[A-Za-z0-9_-]{20,100}$/;

export interface Redemption {
  /** The https form: a page with "Open the app" and the store buttons. Safe to show, email or put in a QR code. */
  httpsUrl: string;
  /** The deep link the app's `redeemWebPurchase` takes: `<scheme>://redeem_web_purchase?redemption_token=…`. */
  deepLink: string | null;
  token: string;
}

/**
 * Reads the `redemption_url` RevenueDot adds when it redirects to your success page. The query string is
 * attacker-controlled (anyone can open /success?redemption_url=…), so only a link on the purchase link's own host, ending in
 * `/r/<token>` (`/pay/r/…` by default, `/r/…` on a custom domain), is accepted. Anything else is ignored, not linked.
 */
export function parseRedemptionUrl(raw: string | null | undefined, purchaseLinkUrl: string, appScheme?: string | null): Redemption | null {
  if (!raw) return null;
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    return null;
  }
  if (url.origin !== new URL(purchaseLinkUrl).origin || url.search || url.hash) return null;
  const m = /^(?:\/[^/]+)*\/r\/([^/]+)$/.exec(url.pathname);
  const token = m?.[1];
  if (!token || !TOKEN.test(token)) return null;
  const scheme = appScheme && /^[a-z][a-z0-9+.-]*$/i.test(appScheme) ? appScheme : null;
  return { httpsUrl: url.toString(), deepLink: scheme ? `${scheme}://redeem_web_purchase?redemption_token=${token}` : null, token };
}

interface SubscriberEntitlement {
  expires_date: string | null;
  product_identifier: string;
  purchase_date: string;
}

/** The part of GET /v1/subscribers/{app_user_id} this page reads. */
export interface Subscriber {
  original_app_user_id: string;
  entitlements: Record<string, SubscriberEntitlement>;
}

/** Entitlements whose expiry is in the future, or that never expire (lifetime purchases). */
export function activeEntitlements(subscriber: Subscriber, now = new Date()): string[] {
  return Object.entries(subscriber.entitlements ?? {})
    .filter(([, e]) => e.expires_date === null || new Date(e.expires_date).getTime() > now.getTime())
    .map(([id]) => id);
}

/**
 * The server-side check: GET /v1/subscribers/{app_user_id} with a secret key. Ask RevenueDot instead of trusting
 * the browser or the success page's URL, which anyone can type.
 * Docs: https://revenuedot.app/docs/api/sdk-endpoints
 */
export async function getSubscriber(baseUrl: string, secretKey: string, appUserId: string): Promise<Subscriber> {
  const res = await fetch(`${baseUrl}/v1/subscribers/${encodeURIComponent(appUserId)}`, {
    headers: { authorization: `Bearer ${secretKey}`, "x-platform": "stripe" },
    cache: "no-store",
  });
  if (!res.ok) throw new Error(`GET /v1/subscribers answered ${res.status}`);
  return ((await res.json()) as { subscriber: Subscriber }).subscriber;
}

/** The settings, read on the server. A missing value is reported on the page instead of crashing it. */
export function settings() {
  const env = process.env;
  return {
    baseUrl: (env.REVENUEDOT_URL ?? "https://api.revenuedot.app").replace(/\/+$/, ""),
    purchaseLinkUrl: env.REVENUEDOT_PURCHASE_LINK_URL ?? "",
    secretKey: env.REVENUEDOT_SECRET_API_KEY ?? "",
    entitlement: env.REVENUEDOT_ENTITLEMENT || "pro",
    appScheme: env.APP_URL_SCHEME || null,
  };
}
