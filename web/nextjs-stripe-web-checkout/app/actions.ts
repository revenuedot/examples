// RevenueDot: open-source, self-hostable alternative to RevenueCat. Same SDK API.
// This file: the server actions behind the page's forms: start a checkout, and the stand-in sign-in.
// Docs: https://revenuedot.app/docs/guides/purchase-links   Migrate from RevenueCat: https://revenuedot.app/docs/migrate
"use server";

import { randomUUID } from "node:crypto";
import { redirect } from "next/navigation";
import { purchaseLinkUrl, settings } from "@/lib/revenuedot";
import { currentAppUserId, signIn, signOut } from "@/lib/session";

/**
 * Sends the buyer to the purchase link. A signed-in buyer's app user id comes from your authenticated session, never
 * from a form field. (Anyone can still open the purchase link with any app_user_id; that only gifts the purchase.)
 */
export async function startCheckout(form: FormData): Promise<void> {
  const { purchaseLinkUrl: link } = settings();
  if (!link) throw new Error("Set REVENUEDOT_PURCHASE_LINK_URL in .env.local");
  const email = String(form.get("email") ?? "").trim().slice(0, 254);
  redirect(purchaseLinkUrl(link, { appUserId: await currentAppUserId(), email: email.includes("@") ? email : null }));
}

export async function signInDemo(): Promise<void> {
  // Your auth would use the user's real id here, the same one the app passes to Purchases.logIn.
  await signIn(`web_demo_${randomUUID().replace(/-/g, "").slice(0, 12)}`);
  redirect("/");
}

export async function signOutDemo(): Promise<void> {
  await signOut();
  redirect("/");
}
