import { existsSync, globSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { expect, test } from "vitest";

const text = (file: string) => readFileSync(file, "utf8");
const documents = globSync(["*.md", "docs/**/*.md", "lib/**/*.md"]);
const anchor = (heading: string) =>
  heading
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s-]/gu, "")
    .trim()
    .replaceAll(" ", "-");
const anchors = (file: string) =>
  [...text(file).matchAll(/^#+ (.+)$/gm)].map(([, heading]) => anchor(heading));

function broken(file: string) {
  const links = [...text(file).matchAll(/\]\(([^)\s]+)\)/g)].map(([, link]) => link);
  return links.filter((link) => {
    if (/^[a-z]+:/.test(link)) return false;
    const [path, section] = link.split("#");
    const target = path ? join(dirname(file), path) : file;
    return !existsSync(target) || (section && !anchors(target).includes(section));
  });
}

test("links in the documents lead somewhere", () => {
  expect(documents).toContain("AGENTS.md");
  expect(documents.flatMap((file) => broken(file).map((link) => `${file} → ${link}`))).toEqual([]);
});

test("the guide names only what the app shows", () => {
  const plain = (words: string) => words.replaceAll("’", "'").replace(/\s+/g, " ");
  const app = plain(globSync("{app,components,lib}/**/*.{ts,tsx}").map(text).join(" "));
  const names = [...text("docs/using-itinit.md").matchAll(/\*\*(.+?)\*\*/g)].flatMap(([, name]) =>
    name.split(" → "),
  );
  expect(names).toContain("Undo");
  expect(names.filter((name) => name !== "×" && !app.includes(plain(name)))).toEqual([]);
});
