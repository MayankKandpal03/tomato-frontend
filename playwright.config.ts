import { defineConfig } from "@playwright/test"

const baseURL = "http://127.0.0.1:4173"
export default defineConfig({
  testDir: "tests",
  timeout: 45000,
  expect: { timeout: 8500 },
  workers: 1,
  use: {
    baseURL,
    actionTimeout: 10000,
    viewport: { width: 1366, height: 858 },
    launchOptions: { executablePath: process.env.CHROMIUM_PATH },
  },
  webServer: {
    command: "npm run dev -- --port 4173 --host 127.0.0.1 --strictPort",
    port: 4173,
    reuseExistingServer: !process.env.CI,
  },
})
