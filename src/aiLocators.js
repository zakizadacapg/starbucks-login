const { createStructuredResponse } = require("./openaiResponses");
const { getDomSnapshotForLLM } = require("./domSnapshot");

function toMaybeRegExp({ pattern, flags }) {
  if (!pattern) return undefined;
  try {
    return new RegExp(pattern, flags || undefined);
  } catch {
    return undefined;
  }
}

function buildLocator(page, candidate) {
  if (!candidate || typeof candidate !== "object") return null;

  if (candidate.strategy === "locator" && typeof candidate.selector === "string") {
    if (!candidate.selector.trim()) return null;
    return page.locator(candidate.selector);
  }

  if (candidate.strategy === "getByRole") {
    const role = candidate.role;
    if (typeof role !== "string" || !role.trim()) return null;
    const name = candidate.name;
    const nameRe = toMaybeRegExp(candidate.name_regex);
    const options = {};
    if (typeof candidate.exact === "boolean") options.exact = candidate.exact;
    if (typeof name === "string" && name.trim()) options.name = name;
    else if (nameRe) options.name = nameRe;
    return page.getByRole(role, options);
  }

  if (candidate.strategy === "getByLabel") {
    const label = candidate.label;
    const labelRe = toMaybeRegExp(candidate.label_regex);
    if (typeof label === "string" && label.trim()) return page.getByLabel(label, { exact: !!candidate.exact });
    if (labelRe) return page.getByLabel(labelRe, { exact: !!candidate.exact });
    return null;
  }

  if (candidate.strategy === "getByPlaceholder") {
    const placeholder = candidate.placeholder;
    const placeholderRe = toMaybeRegExp(candidate.placeholder_regex);
    if (typeof placeholder === "string" && placeholder.trim())
      return page.getByPlaceholder(placeholder, { exact: !!candidate.exact });
    if (placeholderRe) return page.getByPlaceholder(placeholderRe, { exact: !!candidate.exact });
    return null;
  }

  return null;
}

function locatorSchema() {
  return {
    type: "object",
    additionalProperties: false,
    properties: {
      candidates: {
        type: "array",
        minItems: 1,
        maxItems: 6,
        items: {
          type: "object",
          additionalProperties: false,
          properties: {
            strategy: { type: "string", enum: ["getByRole", "getByLabel", "getByPlaceholder", "locator"] },
            why: { type: "string" },

            // locator()
            selector: { type: "string" },

            // getByRole()
            role: { type: "string" },
            name: { type: "string" },
            name_regex: {
              type: "object",
              additionalProperties: false,
              properties: {
                pattern: { type: "string" },
                flags: { type: "string" },
              },
              required: ["pattern", "flags"],
            },
            exact: { type: "boolean" },

            // getByLabel()
            label: { type: "string" },
            label_regex: {
              type: "object",
              additionalProperties: false,
              properties: {
                pattern: { type: "string" },
                flags: { type: "string" },
              },
              required: ["pattern", "flags"],
            },

            // getByPlaceholder()
            placeholder: { type: "string" },
            placeholder_regex: {
              type: "object",
              additionalProperties: false,
              properties: {
                pattern: { type: "string" },
                flags: { type: "string" },
              },
              required: ["pattern", "flags"],
            },
          },
          // Strict JSON schema mode requires 'required' to include *every* key in properties.
          // We keep strategy-specific fields as empty strings/false/null when unused.
          required: [
            "strategy",
            "why",
            "selector",
            "role",
            "name",
            "name_regex",
            "exact",
            "label",
            "label_regex",
            "placeholder",
            "placeholder_regex",
          ],
        },
      },
    },
    required: ["candidates"],
  };
}

async function aiProposeLocators({
  page,
  goal,
  domMaxChars = 120_000,
  apiKey = process.env.OPENAI_API_KEY,
  model = process.env.OPENAI_MODEL || "gpt-5.4-mini",
  previousFailures = [],
}) {
  const dom = await getDomSnapshotForLLM(page, { maxChars: domMaxChars });
  const failures = previousFailures.length ? JSON.stringify(previousFailures.slice(0, 12), null, 2) : "[]";

  const instructions =
    "You generate Playwright locator candidates for a single web page. " +
    "Return only valid JSON that matches the provided schema. " +
    "Prefer stable, user-facing locators (role/label/placeholder) over brittle CSS. " +
    "If the goal is a specific field/button, ensure your candidate is unique and actionable.";

  const user = [
    "PAGE DOM (truncated if needed):\n" + dom,
    "\nGOAL:\n" + goal,
    "\nPREVIOUS FAILURES (if any):\n" + failures,
    "\nNOTES:",
    "- If you use strategy=locator, provide a Playwright selector string for page.locator(...).",
    "- If you use strategy=getByRole, provide role and either name or name_regex.",
    "- If you use strategy=getByLabel, provide label or label_regex.",
    "- If you use strategy=getByPlaceholder, provide placeholder or placeholder_regex.",
    "- If you use *_regex, always include both pattern and flags (flags can be empty string).",
    "- Include every field required by the schema; for unused fields use empty strings, false, or empty-regex pattern/flags.",
  ].join("\n");

  const { parsed } = await createStructuredResponse({
    apiKey,
    model,
    instructions,
    input: [{ role: "user", content: user }],
    schemaName: "locator_candidates",
    schema: locatorSchema(),
    strict: true,
    maxOutputTokens: 1200,
  });

  return parsed;
}

async function aiLocateAndAct({
  page,
  goal,
  action,
  perTryTimeoutMs = 6000,
  maxRounds = 2,
  maxCandidatesPerRound = 6,
  domMaxChars = 120_000,
  apiKey,
  model,
  seedFailures = [],
}) {
  const failures = Array.isArray(seedFailures) ? [...seedFailures] : [];

  for (let round = 1; round <= maxRounds; round++) {
    const { candidates } = await aiProposeLocators({
      page,
      goal,
      domMaxChars,
      apiKey,
      model,
      previousFailures: failures,
    });

    for (const candidate of candidates.slice(0, maxCandidatesPerRound)) {
      const locator = buildLocator(page, candidate);
      if (!locator) {
        failures.push({ round, candidate, error: "Unsupported/invalid candidate shape." });
        continue;
      }

      try {
        await locator.first().waitFor({ state: "visible", timeout: perTryTimeoutMs });
        await action(locator.first());
        return { round, candidate };
      } catch (e) {
        failures.push({
          round,
          candidate,
          error: String(e?.message || e),
        });
      }
    }
  }

  const summary = failures
    .slice(-6)
    .map((f) => `round ${f.round}: ${f.candidate?.strategy} (${f.candidate?.why}) -> ${f.error}`)
    .join("\n");
  throw new Error(`AI locator failed for goal: ${goal}\nRecent failures:\n${summary}`);
}

module.exports = { aiLocateAndAct };
