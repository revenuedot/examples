// RevenueDot: open-source, self-hostable alternative to RevenueCat. Same SDK API.
// This file: plays the mobile app's side of a redemption link without a phone. It sends the same request the
// RevenueCat SDK's redeemWebPurchase sends (POST /v1/subscribers/redeem_purchase with the app's public key) and
// prints the active entitlements. Usage: npm run redeem -- "<redemption link>" <app_user_id>
// Docs: https://revenuedot.app/docs/guides/redemption-links   Migrate from RevenueCat: https://revenuedot.app/docs/migrate
import { loadEnvFile } from "node:process";

try {
  loadEnvFile(".env.local");
} catch {
  // No .env.local: use the shell's environment.
}

const [link, appUserId] = process.argv.slice(2);
const base = (process.env.REVENUEDOT_URL ?? "https://api.revenuedot.app").replace(/\/+$/, "");
const key = process.env.REVENUEDOT_PUBLIC_API_KEY;
if (!link || !appUserId || !key) {
  console.error('Usage: REVENUEDOT_PUBLIC_API_KEY=appl_... npm run redeem -- "<redemption link>" <app_user_id>');
  process.exit(2);
}

// Both forms carry the token: https://…/pay/r/rdrt_… and <scheme>://redeem_web_purchase?redemption_token=rdrt_…
const url = new URL(link);
const token = url.searchParams.get("redemption_token") ?? url.pathname.split("/").pop();

const res = await fetch(`${base}/v1/subscribers/redeem_purchase`, {
  method: "POST",
  headers: { authorization: `Bearer ${key}`, "content-type": "application/json", "x-platform": "ios" },
  body: JSON.stringify({ app_user_id: appUserId, redemption_token: token }),
});
const body = await res.json().catch(() => null);
// The SDK maps these answers to its results: 200 success, 7849 invalidToken, 7852 purchaseBelongsToOtherUser, 7853 expired.
const results = { 7849: "invalidToken", 7852: "purchaseBelongsToOtherUser", 7853: "expired" };
if (!res.ok) {
  console.error(`${results[body?.code] ?? "error"} (HTTP ${res.status}): ${body?.message ?? ""}`);
  process.exit(1);
}
const now = Date.now();
const active = Object.entries(body.subscriber.entitlements)
  .filter(([, e]) => e.expires_date === null || Date.parse(e.expires_date) > now)
  .map(([id]) => id);
console.log(`success: ${appUserId} now has ${active.length ? active.join(", ") : "no active entitlements"}`);
