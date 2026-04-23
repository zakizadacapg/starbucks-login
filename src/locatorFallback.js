const { aiLocateAndAct } = require("./aiLocators");

/**
 * Tries static locator candidates in order; falls back to AI if all fail.
 *
 * staticCandidates: [{ name: string, build: (page) => Locator }]
 */
async function locateAndActWithFallback({
  page,
  goal,
  staticCandidates,
  action,
  perTryTimeoutMs = 6000,
  aiMaxRounds = 2,
}) {
  const silent = process.env.LOCATOR_FALLBACK_SILENT === "1";
  const failures = [];

  for (const candidate of staticCandidates) {
    let locator;
    try {
      locator = candidate.build(page);
    } catch (e) {
      failures.push({ source: "static", name: candidate.name, error: String(e?.message || e) });
      continue;
    }

    try {
      await locator.first().waitFor({ state: "visible", timeout: perTryTimeoutMs });
      await action(locator.first());
      if (!silent) console.log(`[locator] ${goal} -> static: ${candidate.name}`);
      return { source: "static", candidate: candidate.name };
    } catch (e) {
      failures.push({ source: "static", name: candidate.name, error: String(e?.message || e) });
    }
  }

  if (!silent) {
    const summary = failures
      .map((f) => `${f.name}: ${String(f.error).split("\n")[0]}`)
      .slice(0, 6)
      .join(" | ");
    console.log(`[locator] ${goal} -> OpenAI (static failed): ${summary}`);
  }

  // If all static locators fail, ask the model and include the failure context in the "previousFailures" loop.
  const result = await aiLocateAndAct({
    page,
    goal,
    action,
    perTryTimeoutMs,
    maxRounds: aiMaxRounds,
    seedFailures: failures,
  });

  if (!silent) console.log(`[locator] ${goal} -> OpenAI success`);

  return { source: "ai", candidate: result?.candidate };
}

module.exports = { locateAndActWithFallback };
