// RevenueDot: open-source, self-hostable alternative to RevenueCat. Same SDK API.
// This file: POST /api/webhooks/revenuedot. RevenueDot calls it after a web purchase (INITIAL_PURCHASE, store STRIPE)
// and after the app redeems it (PURCHASE_REDEEMED). Every delivery's HMAC signature is checked before it is read.
// Docs: https://revenuedot.app/docs/guides/webhooks   Migrate from RevenueCat: https://revenuedot.app/docs/migrate
import { SIGNATURE_HEADER, authorizationMatches, firstDelivery, verifySignature, type WebhookPayload } from "@/lib/revenuedot-webhook";

// node:crypto is needed for the HMAC check, so this route runs on the Node.js runtime.
export const runtime = "nodejs";

export async function POST(request: Request): Promise<Response> {
  const secret = process.env.REVENUEDOT_WEBHOOK_SECRET;
  if (!secret || secret === "whsec_replace_me") return Response.json({ error: "REVENUEDOT_WEBHOOK_SECRET is not set" }, { status: 500 });

  // Read the raw text first: the signature covers these exact bytes, not a re-serialised object.
  const rawBody = await request.text();
  if (!verifySignature(rawBody, request.headers.get(SIGNATURE_HEADER), secret)) {
    return Response.json({ error: "invalid signature" }, { status: 401 });
  }
  if (!authorizationMatches(request.headers.get("authorization"), process.env.REVENUEDOT_WEBHOOK_AUTHORIZATION)) {
    return Response.json({ error: "invalid authorization" }, { status: 401 });
  }

  const { event } = JSON.parse(rawBody) as WebhookPayload;
  // Only HTTP 200 counts as delivered; anything else is retried.
  if (!firstDelivery(event.id)) return Response.json({ received: true, duplicate: true });

  switch (event.type) {
    case "INITIAL_PURCHASE":
    case "NON_RENEWING_PURCHASE":
      // A web purchase without an app user id is on an anonymous customer ($RCAnonymousID:…) until it is redeemed.
      console.log(`[webhook] ${event.type} ${event.store} ${event.product_id} for ${event.app_user_id} (${event.entitlement_ids?.join(",") ?? "-"})`);
      break;
    case "PURCHASE_REDEEMED":
      // The app called redeemWebPurchase: the purchase moved from the anonymous buyer to the app's user.
      console.log(`[webhook] PURCHASE_REDEEMED ${String(event.redeemed_from)} -> ${String(event.redeemed_by)} (${event.entitlement_ids?.join(",") ?? "-"})`);
      break;
    default:
      console.log(`[webhook] ${event.type} for ${event.app_user_id}`);
  }
  return Response.json({ received: true });
}
