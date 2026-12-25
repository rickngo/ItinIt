import { readdirSync, readFileSync } from "node:fs";
import ts from "typescript";
import { expect, test } from "vitest";

const finders = ["querySelector", "querySelectorAll", "closest", "matches"];
const files = ["app", "components"].flatMap((folder) =>
  readdirSync(folder, { recursive: true, encoding: "utf8" })
    .filter((name) => /\.tsx?$/.test(name))
    .map((name) => folder + "/" + name),
);

test("every class that the code looks for is one that it draws", () => {
  const drawn = new Set<string>();
  const wanted: [name: string, file: string][] = [];
  for (const file of files) {
    const source = ts.createSourceFile(file, readFileSync(file, "utf8"), ts.ScriptTarget.Latest, true);
    const visit = (node: ts.Node, selector: boolean) => {
      if (ts.isStringLiteralLike(node) || ts.isTemplateLiteralToken(node)) {
        if (selector)
          for (const [, name] of node.text.matchAll(/\.([a-z][\w-]*)/g)) wanted.push([name!, file]);
        else for (const name of node.text.split(/\s+/)) drawn.add(name);
      }
      const finds =
        ts.isCallExpression(node) &&
        ts.isPropertyAccessExpression(node.expression) &&
        finders.includes(node.expression.name.text);
      node.forEachChild((child) => visit(child, finds ? child !== node.expression : selector));
    };
    visit(source, false);
  }
  expect(wanted.length).toBeGreaterThan(30);
  expect(wanted.filter(([name]) => !drawn.has(name))).toEqual([]);
});
