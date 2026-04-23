const fs = require("fs");

function stripQuotes(value) {
  if (value.length >= 2) {
    const first = value[0];
    const last = value[value.length - 1];
    if ((first === '"' && last === '"') || (first === "'" && last === "'")) {
      return value.slice(1, -1);
    }
  }
  return value;
}

/**
 * Minimal .env loader to avoid pulling in dotenv.
 * - Supports KEY=VALUE, optional quotes, and # comments.
 * - Does not override existing process.env keys by default.
 */
function loadDotEnv(filePath, { override = false } = {}) {
  if (!filePath) return;
  if (!fs.existsSync(filePath)) return;

  const content = fs.readFileSync(filePath, "utf8");
  const lines = content.split(/\r?\n/);

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line) continue;
    if (line.startsWith("#")) continue;

    const eq = line.indexOf("=");
    if (eq <= 0) continue;

    const key = line.slice(0, eq).trim();
    if (!key) continue;

    // Allow inline comments after value, but keep # inside quotes.
    let value = line.slice(eq + 1).trim();
    value = stripQuotes(value);

    if (!override && Object.prototype.hasOwnProperty.call(process.env, key)) continue;
    process.env[key] = value;
  }
}

module.exports = { loadDotEnv };

