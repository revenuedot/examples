// RevenueDot: open-source, self-hostable alternative to RevenueCat. Same SDK API.
// This file: the success page. Set it as the web config's success_redirect_url (success_mode "redirect"); after a paid
// checkout RevenueDot redirects here and adds redemption_url when the buyer had no app user id.
// Docs: https://revenuedot.app/docs/guides/redemption-links   Migrate from RevenueCat: https://revenuedot.app/docs/migrate
import Link from "next/link";
import { parseRedemptionUrl, settings } from "@/lib/revenuedot";
import { currentAppUserId } from "@/lib/session";

export const dynamic = "force-dynamic";

export default async function Success({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const q = await searchParams;
  const s = settings();
  const raw = typeof q.redemption_url === "string" ? q.redemption_url : null;
  const redemption = s.purchaseLinkUrl ? parseRedemptionUrl(raw, s.purchaseLinkUrl, s.appScheme) : null;

  // This page is only a thank-you. Whether the buyer has access is decided by RevenueDot (see the home page's
  // server-side check), never by this URL, which anyone can open.
  if (!redemption && !(await currentAppUserId())) {
    // A guest whose link is missing or was refused: the link is also emailed, so point there instead of claiming an account.
    if (raw) console.warn("ignored a redemption_url that is not on the purchase link's host");
    return (
      <>
        <h1>Thanks for your purchase</h1>
        <p>Check your email for the link that unlocks the app. Open it on the phone where the app is installed.</p>
        <Link className="button secondary" href="/">Back</Link>
      </>
    );
  }
  if (!redemption) {
    return (
      <>
        <h1>Thanks for your purchase</h1>
        <p>Your purchase is linked to your account. Open the app and sign in to use it.</p>
        <Link className="button secondary" href="/">Back</Link>
      </>
    );
  }
  return (
    <>
      <h1>You are in</h1>
      <p>Open this page on the phone where the app is installed. The button unlocks Pro in the app.</p>
      <div className="stack">
        {redemption.deepLink && (
          <a className="button" href={redemption.deepLink}>Open the app</a>
        )}
        <a className="button secondary" href={redemption.httpsUrl}>Open the unlock page</a>
      </div>
      <section>
        <p className="muted">
          If you gave an email, the link is in your inbox too. It works for 24 hours by default; opening an expired
          link in the app emails a new one.
        </p>
        <p className="muted">
          Unlock link: <code>{redemption.httpsUrl}</code>
        </p>
      </section>
    </>
  );
}
