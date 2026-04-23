# Playwright + AI Locators (DOM -> OpenAI -> Retry)

This project mirrors the simple Starbucks login test, but instead of hardcoding locators it:

1. Grabs the current page DOM
2. Sends it to OpenAI's Responses API with a JSON schema
3. Gets back locator candidates
4. Tries them and re-prompts with failure details if needed

## Setup

```bash
npm install
npx playwright install
```

Create `.env` (you can copy from `.env.example`) and set:

- `OPENAI_API_KEY`
- `STARBUCKS_EMAIL`
- `STARBUCKS_PASSWORD`
- Optional: `OPENAI_MODEL` (defaults to `gpt-5.4-mini`)

## Run

```bash
npm test
npm run test:headed
# or (equivalent)
npx playwright test --headed
```

## Notes

- This uses Node 18+ (for built-in `fetch`).
- The DOM is truncated before sending to the model to avoid huge requests.
- The DOM snapshot scrubs typed input values before sending to OpenAI.
- CAPTCHA/MFA may still block a fully automated login.

## If Chromium Crashes

If you see a Crashpad permission error on macOS (writing under `~/Library/...`), run with:

```bash
PLAYWRIGHT_FIX_CRASHPAD=1 npx playwright test --headed
```

## Debug

The test prints whether each step used a static locator or fell back to OpenAI.

To silence these logs:

```bash
LOCATOR_FALLBACK_SILENT=1 npx playwright test --headed
```
