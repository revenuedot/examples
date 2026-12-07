// RevenueDot: open-source, self-hostable alternative to RevenueCat. Same SDK API.
// This file: the pricing page. "Continue to checkout" opens the RevenueDot purchase link, which runs Stripe Checkout.
// A signed-in visitor sees their entitlement, checked on the server with a secret key.
// Docs: https://revenuedot.app/docs/guides/web-billing   Migrate from RevenueCat: https://revenuedot.app/docs/migrate
import { activeEntitlements, getSubscriber, settings } from "@/lib/revenuedot";
import { currentAppUserId } from "@/lib/session";
import { signInDemo, signOutDemo, startCheckout } from "./actions";

// Entitlements change after a purchase, so this page is rendered on every request.
export const dynamic = "force-dynamic";

async function entitlementStatus(appUserId: string): Promise<string> {
  const s = settings();
  if (!s.secretKey) return "Set REVENUEDOT_SECRET_API_KEY to check entitlements.";
  try {
    const active = activeEntitlements(await getSubscriber(s.baseUrl, s.secretKey, appUserId));
    return active.includes(s.entitlement) ? `${s.entitlement} is active.` : `${s.entitlement} is not active.`;
  } catch (e) {
    return `Could not check: ${(e as Error).message}`;
  }
}

export default async function Home() {
  const appUserId = await currentAppUserId();
  const configured = Boolean(settings().purchaseLinkUrl);
  return (
    <>
      <h1>
        <span className="dot" aria-hidden />
        Scanner Pro
      </h1>
      <p className="muted">Buy here, use it in the iOS and Android app.</p>
      <ul>
        <li>Unlimited scans and exports</li>
        <li>Text recognition in 40 languages</li>
        <li>Sync across your phone and tablet</li>
      </ul>

      <section className="stack">
        <form action={startCheckout}>
          <label htmlFor="email">Email for your receipt and unlock link</label>
          <input id="email" name="email" type="email" autoComplete="email" placeholder="you@example.com" />
          <button type="submit" disabled={!configured}>
            Continue to checkout
          </button>
        </form>
        {!configured && <p className="muted">Set REVENUEDOT_PURCHASE_LINK_URL in .env.local to turn on checkout.</p>}
        <p className="muted">
          {appUserId
            ? "You are signed in, so the purchase goes straight to your account."
            : "No account needed. After paying you get a link that unlocks the app."}
        </p>
      </section>

      <section className="stack">
        {appUserId ? (
          <>
            <p>
              Signed in as <code>{appUserId}</code>. {await entitlementStatus(appUserId)}
            </p>
            <form action={signOutDemo}>
              <button type="submit" className="secondary">Sign out</button>
            </form>
          </>
        ) : (
          <form action={signInDemo}>
            <button type="submit" className="secondary">Sign in (demo account)</button>
          </form>
        )}
      </section>
    </>
  );
}
