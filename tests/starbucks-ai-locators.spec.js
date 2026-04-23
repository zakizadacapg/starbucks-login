const { test, expect } = require("@playwright/test");

const { locateAndActWithFallback } = require("../src/locatorFallback");

test("Starbucks login using AI-proposed locators (DOM -> OpenAI -> retry)", async ({ page }) => {
  const openaiKey = process.env.OPENAI_API_KEY;
  const email = process.env.STARBUCKS_EMAIL;
  const password = process.env.STARBUCKS_PASSWORD;

  test.skip(!openaiKey, "Set OPENAI_API_KEY to run this test.");
  test.skip(!email || !password, "Set STARBUCKS_EMAIL and STARBUCKS_PASSWORD to run this test.");

  await page.goto("https://www.starbucks.com/account/signin?ReturnUrl=%2F", { waitUntil: "domcontentloaded" });

  await locateAndActWithFallback({
    page,
    goal: "Locate the email/username input for the Starbucks sign-in form.",
    staticCandidates: [
      { name: "label(email|username)", build: (p) => p.getByLabel(/username|email/i) },
      { name: "role(textbox,name=email|username)", build: (p) => p.getByRole("textbox", { name: /username|email/i }) },
      { name: "css(input[type=email]|name*=email)", build: (p) => p.locator("input[type='email'], input[name*='email' i], input[id*='email' i]") },
    ],
    action: async (locator) => locator.fill(email),
  });

  await locateAndActWithFallback({
    page,
    goal: "Locate the password input for the Starbucks sign-in form.",
    staticCandidates: [
      { name: "role(textbox,name=password)", build: (p) => p.getByRole("textbox", { name: /password/i }) },
      { name: "label(password)", build: (p) => p.getByLabel(/password/i) },
      { name: "css(input[type=password])", build: (p) => p.locator("input[type='password']") },
    ],
    action: async (locator) => locator.fill(password),
  });

  await locateAndActWithFallback({
    page,
    goal: "Locate and click the primary Sign in button to submit the Starbucks sign-in form.",
    staticCandidates: [
      { name: "role(button,name=sign in)", build: (p) => p.getByRole("button", { name: /sign in/i }) },
      { name: "css(button:has-text(Sign in))", build: (p) => p.locator("button:has-text('Sign in')") },
      { name: "css([type=submit])", build: (p) => p.locator("button[type='submit'], input[type='submit']") },
    ],
    action: async (locator) => locator.click(),
  });

  // Extra verification like CAPTCHA or MFA can interrupt a fully automated login.
  await expect(page).not.toHaveURL(/\/account\/signin/i);
});
