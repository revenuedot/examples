// RevenueDot: open-source, self-hostable alternative to RevenueCat. Same SDK API.
// This file: a stand-in for your own sign-in. It keeps an app user id in an httpOnly cookie; replace it with your auth.
// The id must be the same one your app passes to Purchases.logIn, so a web purchase lands on the same customer.
// Docs: https://revenuedot.app/docs/concepts/customers-and-app-user-ids
import { cookies } from "next/headers";

const COOKIE = "demo_app_user_id";

export async function currentAppUserId(): Promise<string | null> {
  return (await cookies()).get(COOKIE)?.value ?? null;
}

export async function signIn(appUserId: string): Promise<void> {
  (await cookies()).set(COOKIE, appUserId, { httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", path: "/" });
}

export async function signOut(): Promise<void> {
  (await cookies()).delete(COOKIE);
}
