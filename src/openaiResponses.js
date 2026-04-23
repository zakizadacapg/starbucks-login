/**
 * Minimal Responses API client (fetch-based) so we don't depend on SDK module formats.
 * Node 18+ required for global fetch.
 */

const OPENAI_API_URL = "https://api.openai.com/v1/responses";

function getOutputText(responseJson) {
  const output = Array.isArray(responseJson?.output) ? responseJson.output : [];
  const texts = [];

  for (const item of output) {
    if (item?.type !== "message") continue;
    const content = Array.isArray(item?.content) ? item.content : [];
    for (const part of content) {
      if (part?.type === "output_text" && typeof part?.text === "string") {
        texts.push(part.text);
      }
    }
  }

  return texts.join("").trim();
}

async function createStructuredResponse({
  apiKey,
  model,
  instructions,
  input,
  schemaName,
  schema,
  strict = true,
  maxOutputTokens = 1200,
}) {
  if (!apiKey) throw new Error("Missing OpenAI API key (set OPENAI_API_KEY).");

  const body = {
    model,
    instructions,
    input,
    max_output_tokens: maxOutputTokens,
    text: {
      format: {
        type: "json_schema",
        name: schemaName,
        strict,
        schema,
      },
    },
  };

  const res = await fetch(OPENAI_API_URL, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(body),
  });

  const json = await res.json().catch(() => null);
  if (!res.ok) {
    const msg = json?.error?.message || `OpenAI API error (HTTP ${res.status}).`;
    throw new Error(msg);
  }

  const text = getOutputText(json);
  if (!text) throw new Error("OpenAI returned no output_text content.");

  let parsed;
  try {
    parsed = JSON.parse(text);
  } catch (e) {
    const preview = text.length > 400 ? `${text.slice(0, 400)}…` : text;
    throw new Error(`Failed to parse JSON from model output. Output preview: ${preview}`);
  }

  return { json, text, parsed };
}

module.exports = { createStructuredResponse };

