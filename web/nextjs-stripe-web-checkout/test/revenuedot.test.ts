// RevenueDot: open-source, self-hostable alternative to RevenueCat. Same SDK API.
// This file: unit tests for the purchase link URL, the redemption link check and the entitlement filter.
// Docs: https://revenuedot.app/docs/guides/web-billing   Migrate from RevenueCat: https://revenuedot.app/docs/migrate
import { describe, expect, it } from "vitest";
import { activeEntitlements, parseRedemptionUrl, purchaseLinkUrl } from "@/lib/revenuedot";

const LINK = "https://api.revenuedot.app/pay/scanner/go-pro";
const TOKEN = "rdrt_q8XcA1b2C3d4E5f6G7h8I9j0K1l2M3n4O5p6Q7r8S9t";

describe("purchaseLinkUrl", () => {
  it("adds the signed-in user's app user id and the email", () => {
    const u = new URL(purchaseLinkUrl(LINK, { appUserId: "user 1/ä", email: "ana@example.com" }));
    expect(u.origin + u.pathname).toBe(LINK);
    expect(u.searchParams.get("app_user_id")).toBe("user 1/ä");
    expect(u.searchParams.get("email")).toBe("ana@example.com");
  });
  it("leaves both out for a guest, so the buyer gets a redemption link", () => {
    expect(purchaseLinkUrl(LINK, {})).toBe(LINK);
  });
});

describe("parseRedemptionUrl", () => {
  it("accepts the purchase link host's /pay/r/<token> and builds the deep link", () => {
    expect(parseRedemptionUrl(`https://api.revenuedot.app/pay/r/${TOKEN}`, LINK, "scanner")).toEqual({
      httpsUrl: `https://api.revenuedot.app/pay/r/${TOKEN}`,
      deepLink: `scanner://redeem_web_purchase?redemption_token=${TOKEN}`,
      token: TOKEN,
    });
  });
  it("accepts /r/<token> on a custom domain", () => {
    expect(parseRedemptionUrl(`https://pay.scanner.example/r/${TOKEN}`, "https://pay.scanner.example/go-pro", null)?.deepLink).toBeNull();
  });
  it("accepts a self-hosted pay base with its own path (REVENUEDOT_PAY_URL)", () => {
    expect(parseRedemptionUrl(`https://example.com/checkout/r/${TOKEN}`, "https://example.com/checkout/scanner/go-pro", null)?.token).toBe(TOKEN);
  });
  it("refuses other hosts, schemes, paths and malformed tokens", () => {
    for (const raw of [
      `https://evil.example/pay/r/${TOKEN}`,
      `http://api.revenuedot.app/pay/r/${TOKEN}`,
      `javascript:alert(1)//api.revenuedot.app/pay/r/${TOKEN}`,
      `https://api.revenuedot.app/pay/scanner/${TOKEN}`,
      `https://api.revenuedot.app/pay/r/${TOKEN}/extra`,
      `https://api.revenuedot.app/pay/r/${TOKEN}?next=https://evil.example`,
      "https://api.revenuedot.app/pay/r/rdrt_short",
      "https://api.revenuedot.app/pay/r/not-a-token-at-all-not-a-token",
      "not a url",
      "",
      null,
    ]) {
      expect(parseRedemptionUrl(raw, LINK, "scanner")).toBeNull();
    }
  });
  it("drops an app scheme that is not a plain scheme name", () => {
    expect(parseRedemptionUrl(`https://api.revenuedot.app/pay/r/${TOKEN}`, LINK, "javascript:alert(1)//")?.deepLink).toBeNull();
  });
});

describe("activeEntitlements", () => {
  const now = new Date("2026-12-07T12:00:00Z");
  it("keeps unexpired and lifetime entitlements", () => {
    const subscriber = {
      original_app_user_id: "user_1",
      entitlements: {
        pro: { expires_date: "2027-01-07T12:00:00Z", product_identifier: "price_1", purchase_date: "2026-12-07T12:00:00Z" },
        lifetime: { expires_date: null, product_identifier: "price_2", purchase_date: "2026-01-01T00:00:00Z" },
        old: { expires_date: "2026-11-01T00:00:00Z", product_identifier: "price_3", purchase_date: "2026-10-01T00:00:00Z" },
      },
    };
    expect(activeEntitlements(subscriber, now)).toEqual(["pro", "lifetime"]);
  });
});
