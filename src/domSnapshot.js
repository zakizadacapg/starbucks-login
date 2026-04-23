async function getDomSnapshotForLLM(page, { maxChars = 120_000 } = {}) {
  const html = await page.evaluate(() => {
    const clone = document.documentElement.cloneNode(true);

    // Strip high-noise nodes that rarely help with locator intent.
    clone.querySelectorAll("script, style, noscript, template").forEach((el) => el.remove());

    // Avoid leaking user-entered data to the model (email, etc.).
    // Note: password values typically aren't reflected into the DOM, but we scrub anyway.
    clone.querySelectorAll("input, textarea").forEach((el) => {
      if (el.tagName === "INPUT") el.removeAttribute("value");
      if (el.tagName === "TEXTAREA") el.textContent = "";
    });

    // Remove huge inline base64 strings (common in styles/img placeholders).
    const walker = document.createTreeWalker(clone, NodeFilter.SHOW_ELEMENT);
    while (walker.nextNode()) {
      const el = walker.currentNode;
      if (!el?.attributes) continue;
      for (const attr of Array.from(el.attributes)) {
        if (!attr?.value) continue;
        if (attr.value.startsWith("data:") && attr.value.length > 200) {
          el.setAttribute(attr.name, "data:…");
        }
      }
    }

    return "<!doctype html>\n" + clone.outerHTML;
  });

  if (typeof html !== "string") return "";
  if (html.length <= maxChars) return html;
  return html.slice(0, maxChars) + "\n<!-- truncated -->";
}

module.exports = { getDomSnapshotForLLM };
