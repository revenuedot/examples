// RevenueDot: open-source, self-hostable alternative to RevenueCat. Same SDK API.
// This file: test runner config for the unit tests (link building, redemption links, entitlements, webhook signatures).
// Docs: https://revenuedot.app/docs/guides/web-billing   Migrate from RevenueCat: https://revenuedot.app/docs/migrate
import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

// "@/..." mirrors the tsconfig path alias Next.js uses.
export default defineConfig({
  resolve: { alias: { "@": fileURLToPath(new URL(".", import.meta.url)) } },
  test: { include: ["test/**/*.test.ts"] },
});
