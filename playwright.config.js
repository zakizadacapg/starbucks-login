// @ts-check
const { defineConfig, devices } = require("@playwright/test");

// Load local .env once for the whole test run (without adding the dotenv dependency).
require("./src/loadDotEnv").loadDotEnv(require("path").join(__dirname, ".env"));

const fixCrashpad = process.env.PLAYWRIGHT_FIX_CRASHPAD === "1";

module.exports = defineConfig({
  testDir: "./tests",
  timeout: 60 * 1000,
  expect: {
    timeout: 10_000,
  },
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 2 : 0,
  workers: process.env.CI ? 1 : undefined,
  reporter: "html",
  use: {
    trace: "on-first-retry",
    screenshot: "only-on-failure",
    video: "retain-on-failure",
    ...(fixCrashpad
      ? {
          launchOptions: {
            // Some macOS setups can deny Chromium access to Crashpad settings under ~/Library.
            args: ["--disable-crash-reporter", "--disable-crashpad"],
            env: {
              ...process.env,
              // Use an ephemeral HOME to avoid writing into ~/Library.
              HOME: require("os").tmpdir(),
            },
          },
        }
      : {}),
  },
  projects: [
    {
      name: "chromium",
      use: { ...devices["Desktop Chrome"] },
    },
  ],
});
