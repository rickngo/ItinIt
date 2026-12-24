import { readdirSync, readFileSync } from "node:fs";
import { expect, test } from "vitest";

test("uses only the text sizes and hint style listed in DESIGN.md", () => {
  const files = ["app", "components"].flatMap((folder) =>
    readdirSync(folder)
      .filter((name) => /\.(css|tsx)$/.test(name))
      .map((name) => folder + "/" + name),
  );
  const sizes = new Set([".6875rem", ".75rem", ".8125rem", ".875rem", "1rem", "1.25rem", "1.5rem", "2rem"]);
  for (const file of files) {
    const text = readFileSync(file, "utf8");
    if (file.endsWith(".tsx")) {
      expect(text.match(/<(?:button|span|a|i|b|small|div|select)\b[^>]*\stitle=/g), file).toBeNull();
      continue;
    }
    const used = [
      ...text.matchAll(/font-size:\s*([^;}]+)|(?:font|--[\w-]*place):[^;}]*?([\d.]+(?:rem|px|em))(?=[/\s])/g),
    ]
      .map((match) => (match[1] ?? match[2]).trim().replace(/^0\./, "."))
      .filter((size) => /^[\d.]/.test(size));
    expect(
      used.filter((size) => !sizes.has(size)),
      file,
    ).toEqual([]);
  }
});
