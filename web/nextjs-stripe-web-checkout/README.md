# Sell on the web with Stripe and unlock the app (Next.js App Router)

## What this is
A Next.js 16 (App Router) page that sells "Scanner Pro" on the web through Stripe and unlocks the same `pro` entitlement in the iOS and Android app. It uses RevenueDot's web billing: a **purchase link** runs Stripe Checkout in your own Stripe account, and a **redemption link** moves a guest's purchase to the app's user when the app calls `redeemWebPurchase`. You write no Stripe code and hold no Stripe key.

1. **`/`**: the pricing page. **Continue to checkout** opens the purchase link, with the buyer's email and, when they are signed in, their app user id.
2. **Stripe Checkout**: RevenueDot's purchase link page shows the plans and creates the Checkout Session.
3. **`/success`**: RevenueDot redirects here after payment. A guest sees **Open the app** (the `scanner://redeem_web_purchase?redemption_token=…` deep link) and the https unlock link, which is also emailed. A signed-in buyer needs no link: the purchase is already on their account.
4. **The app** passes the link to `redeemWebPurchase` and `pro` is active.
5. **`POST /api/webhooks/revenuedot`** gets `INITIAL_PURCHASE` (store `STRIPE`) and `PURCHASE_REDEEMED`, after checking each delivery's HMAC signature.

**Status: verified on 2026-12-07.** `npm test` (14 tests), `npm run typecheck` and `next build` pass with Next.js 16.5. End to end, the built app (`next start`) ran against a real RevenueDot server (the `revenuedot/revenuedot` main branch on Postgres) connected to a Stripe test-mode account, and paid on the real Stripe Checkout with the test card 4242 4242 4242 4242:
- **Guest:** checkout without an app user id, then RevenueDot redirected to `/success` with the redemption link. `npm run redeem` sent the SDK's redeem request as a new app user, the server answered `success` with `pro` active, and a second user got `purchaseBelongsToOtherUser`. `GET /v1/subscribers` with the secret key showed `pro` until a month later.
- **Signed in:** the purchase link carried the demo `app_user_id`, and the home page's server-side check changed from "pro is not active" to "pro is active".
- **Webhooks:** the route accepted the server's signed `INITIAL_PURCHASE` and `PURCHASE_REDEEMED` deliveries.

Not run here: the redeem call from a real iOS or Android app, and RevenueDot Cloud (the run used a local server, which runs the same code).

## Why RevenueDot
RevenueDot is the open-source, self-hostable alternative to RevenueCat: free, and it speaks the same API as the RevenueCat SDKs, so apps switch by setting one proxy URL. Web purchases run on your own Stripe account and RevenueDot takes no fee on them.

## Run it
First set up web billing on your RevenueDot project, once: connect Stripe with a restricted key and the webhook, add a web config, create a web product that unlocks `pro`, and put it in an offering. [Sell on the web with Stripe](https://revenuedot.app/docs/guides/web-billing) walks through each step with the dashboard and the API. Use a **test-mode** Stripe key (`rk_test_…`) while you try it. Then:

You need Node.js 20.12 or newer.

```bash
cd web/nextjs-stripe-web-checkout
npm install
cp .env.example .env.local     # see the table below
npm test                       # unit tests: link building, redemption links, entitlements, webhook signatures
npm run dev                    # http://localhost:5210
```

| Variable | Where it comes from |
|---|---|
| `REVENUEDOT_URL` | `https://api.revenuedot.app`, or your own server |
| `REVENUEDOT_PURCHASE_LINK_URL` | The purchase link's `url`: **Funnels > Purchase links > Create purchase link**, or `POST /v2/projects/{project_id}/purchase_links` |
| `REVENUEDOT_SECRET_API_KEY` | A secret key (`sk_…`) from **API keys**, for the server-side entitlement check |
| `REVENUEDOT_ENTITLEMENT` | The entitlement your web product unlocks, such as `pro` |
| `APP_URL_SCHEME` | The web config's `app_scheme`: copy it from `GET /v2/projects/{project_id}/apps/{app_id}/web_config` (the default is `rd-` and 10 hex characters). Empty shows only the https link |
| `REVENUEDOT_WEBHOOK_SECRET` | The `signing_secret` returned when you create a webhook to `https://<this site>/api/webhooks/revenuedot` |
| `REVENUEDOT_WEBHOOK_AUTHORIZATION` | Optional: the `Authorization` header value you set on the webhook |
| `REVENUEDOT_PUBLIC_API_KEY` | Only for `npm run redeem`: your app's public SDK key |

Send buyers back to this site by setting the web config's success page to it:

```bash
curl -s -X PUT "$REVENUEDOT_URL/v2/projects/$PROJECT_ID/apps/$STRIPE_APP_ID/web_config" \
  -H "Authorization: Bearer $SECRET_KEY" -H "Content-Type: application/json" \
  -d '{"success_mode":"redirect","success_redirect_url":"https://your-site.example/success"}'
```

`success_redirect_url` must be https. To try it from your laptop, put the dev server behind an https tunnel (for example `cloudflared tunnel --url http://localhost:5210`) and use that address. Without a redirect, RevenueDot's own success page shows the same **Open the app** button.

Open the page, enter an email, **Continue to checkout**, pick the plan, and pay with Stripe's test card `4242 4242 4242 4242` (any future date, any CVC). You land on `/success`. Copy the unlock link and play the app's side without a phone:

```bash
npm run redeem -- "https://api.revenuedot.app/pay/r/rdrt_…" user_123
# success: user_123 now has pro
```

Click **Sign in (demo account)** before buying to try the signed-in path: the home page then shows whether `pro` is active, checked on the server.

## How it works
- **`app/actions.ts`** is a server action that redirects to the purchase link with `?email=` and, for a signed-in buyer, `?app_user_id=`. The id comes from the session, never from a form field. `lib/session.ts` is an unsigned demo cookie that a visitor can edit: replace it with your auth's verified session. Use the same id your app passes to `Purchases.logIn`. (Anyone can open a purchase link with any `app_user_id`; paying that way only gifts the purchase to that user.) See [Purchase links](https://revenuedot.app/docs/guides/purchase-links).
- **RevenueDot runs the checkout.** The purchase link page creates the Stripe Checkout Session with your Stripe key, and records the purchase when Stripe sends the buyer back (the Stripe webhook covers a closed tab). This site never sees a card or a Stripe key.
- **Who owns a guest's purchase.** Without an app user id, RevenueDot puts the purchase on a new anonymous customer (`$RCAnonymousID:…`) and issues a redemption token. With `success_mode: "redirect"` it adds `redemption_url` (`https://…/pay/r/rdrt_…`) to your success page's address.
- **`app/success/page.tsx`** shows the link only after `lib/revenuedot.ts` checks it: same host as the purchase link, a path ending in `/r/<token>` (`/pay/r/…`, or `/r/…` on a custom domain), and a well-formed `rdrt_` token. Anyone can open `/success?redemption_url=…`, so anything else is ignored rather than linked, and a guest is sent to the emailed link instead. The page is only a thank-you; it never grants access.
- **The app side.** Register the URL scheme, then pass the link to the SDK, as in [Redemption links](https://revenuedot.app/docs/guides/redemption-links):

  ```swift
  .onOpenURL { url in
      guard let redemption = url.asWebPurchaseRedemption else { return }
      Task { _ = await Purchases.shared.redeemWebPurchase(redemption) }
  }
  ```
  ```kotlin
  intent.asWebPurchaseRedemption()?.let { Purchases.sharedInstance.redeemWebPurchase(it) { result -> /* show it */ } }
  ```
  The SDK calls `POST /v1/subscribers/redeem_purchase`; the results are `success`, `invalidToken`, `purchaseBelongsToOtherUser` and `expired` (a new link is emailed). `scripts/redeem.mjs` sends the same request.
- **The entitlement check** in `app/page.tsx` calls `GET /v1/subscribers/{app_user_id}` with the secret key on the server and keeps entitlements whose `expires_date` is in the future or null.
- **Secrets stay on the server.** No variable has the `NEXT_PUBLIC_` prefix and there is no client component, so the secret key and the webhook secret never reach the browser bundle.
- **`app/api/webhooks/revenuedot/route.ts`** reads the raw body, checks `X-RevenueCat-Webhook-Signature` (`HMAC-SHA256(secret, "<t>.<body>")`, constant-time, at most 5 minutes old), answers 500 when the secret is not set, and ignores a retried delivery's duplicate `event.id`. See [Webhooks](https://revenuedot.app/docs/guides/webhooks).

## Migrate from RevenueCat
RevenueCat Web Billing (`rcb_` keys and its hosted purchase links) maps to RevenueDot's purchase links and redemption links, on your own Stripe account. The app code does not change: `redeemWebPurchase` and its results are the same, with the SDK's proxy URL pointing at RevenueDot.

```diff
- const checkoutUrl = "https://pay.rev.cat/<token>/" + encodeURIComponent(appUserId);
+ const checkoutUrl = "https://api.revenuedot.app/pay/scanner/go-pro?app_user_id=" + encodeURIComponent(appUserId);
```

## Docs
- [Sell on the web with Stripe](https://revenuedot.app/docs/guides/web-billing)
- [Purchase links](https://revenuedot.app/docs/guides/purchase-links)
- [Redemption links](https://revenuedot.app/docs/guides/redemption-links)
- [Webhooks](https://revenuedot.app/docs/guides/webhooks)

## Related examples
- [`web/nextjs-purchases-js`](../nextjs-purchases-js): a web funnel with purchases-js and the Test Store.
- [`backend/nextjs-webhook`](../../backend/nextjs-webhook): the webhook route on its own, with a captured real delivery.
- [`mobile/ios-swiftui`](../../mobile/ios-swiftui) and [`mobile/android-compose`](../../mobile/android-compose): apps to add the redeem call to.
