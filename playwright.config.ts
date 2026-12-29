import { defineConfig, devices } from "@playwright/test";

export default defineConfig({
  testDir: "tests",
  testMatch: "*.e2e.ts",
  workers: 1, // the tests share one sample vault
  use: { baseURL: "http://localhost:4173", trace: "off", timezoneId: "Europe/London" },
  projects: [
    { name: "desktop", use: { ...devices["Desktop Chrome"] } },
    { name: "phone", use: { ...devices["Pixel 7"] } },
  ],
  webServer: {
    command: "node scripts/make-sample-vault.mjs && npx vite build && npx vite preview --port 4173 --strictPort",
    env: { BRAIN_LOCAL_VAULT: ".sample-vault" },
    url: "http://localhost:4173",
  },
});
