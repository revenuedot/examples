// RevenueDot: open-source, self-hostable alternative to RevenueCat. Same SDK API.
// This file: tests the webhook route: a correctly signed PURCHASE_REDEEMED is accepted once; a wrong signature,
// a changed body, an old timestamp and a missing secret are refused.
// Docs: https://revenuedot.app/docs/guides/webhooks   Migrate from RevenueCat: https://revenuedot.app/docs/migrate
import { createHmac } from "node:crypto";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { POST } from "@/app/api/webhooks/revenuedot/route";

const SECRET = "whsec_test_only_not_a_real_secret";
const body = JSON.stringify({
  api_version: "1.0",
  event: {
    type: "PURCHASE_REDEEMED", id: "5B2E8C1D-9F3A-4E7B-A6C0-1D2E3F4A5B6C", app_id: "appstrp8k2m9q4", store: "STRIPE", environment: "SANDBOX",
    redeemed_from: ["$RCAnonymousID:7c1e9b2f4a6d48e3b05f9a8c2d1e3f47"], redeemed_by: ["user_1"], product_id: "price_1QxR2nKc8Hn4AbCd",
    entitlement_ids: ["pro"], app_user_id: "user_1", event_timestamp_ms: 1790801342625,
  },
});
const sign = (raw: string, t: number, secret = SECRET) => `t=${t},v1=${createHmac("sha256", secret).update(`${t}.${raw}`).digest("hex")}`;
const post = (raw: string, signature: string) =>
  POST(new Request("http://localhost/api/webhooks/revenuedot", { method: "POST", headers: { "content-type": "application/json", "x-revenuecat-webhook-signature": signature }, body: raw }));
const now = () => Math.floor(Date.now() / 1000);

describe("POST /api/webhooks/revenuedot", () => {
  beforeEach(() => {
    vi.stubEnv("REVENUEDOT_WEBHOOK_SECRET", SECRET);
    vi.spyOn(console, "log").mockImplementation(() => {});
  });
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
  });

  it("accepts a signed delivery once and answers a retry as a duplicate", async () => {
    const first = await post(body, sign(body, now()));
    expect(first.status).toBe(200);
    expect(await first.json()).toEqual({ received: true });
    expect(console.log).toHaveBeenCalledWith(expect.stringContaining("PURCHASE_REDEEMED"));
    expect(await (await post(body, sign(body, now()))).json()).toEqual({ received: true, duplicate: true });
  });
  it("refuses a signature made with another secret", async () => {
    expect((await post(body, sign(body, now(), "whsec_other"))).status).toBe(401);
  });
  it("refuses a changed body", async () => {
    expect((await post(body.replace("user_1", "user_2"), sign(body, now()))).status).toBe(401);
  });
  it("refuses a delivery signed more than 5 minutes ago", async () => {
    expect((await post(body, sign(body, now() - 301))).status).toBe(401);
  });
  it("refuses a missing or malformed signature header", async () => {
    expect((await post(body, "")).status).toBe(401);
    expect((await post(body, "t=1,v1=zz")).status).toBe(401);
  });
  it("answers 500 when the secret is not set, so nothing unsigned is trusted", async () => {
    vi.stubEnv("REVENUEDOT_WEBHOOK_SECRET", "");
    expect((await post(body, sign(body, now()))).status).toBe(500);
  });
});
