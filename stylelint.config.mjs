import { globSync, readFileSync } from "node:fs";
import path from "node:path";
import postcss from "postcss";
import selectorParser from "postcss-selector-parser";
import stylelint from "stylelint";

const limit = 500;
const name = "itinit/max-lines";
const maxLines = stylelint.createPlugin(name, (on) => (root, result) => {
  const lines = root.source.input.css.trimEnd().split("\n").length;
  if (on && lines > limit)
    stylelint.utils.report({
      ruleName: name,
      result,
      node: root,
      message: `This file has ${lines} lines. Split it below ${limit}.`,
    });
});

const isName = (node) => node.type === "id" || (node.type === "class" && !node.value.startsWith("lucide-"));

function styledName(selector) {
  const parts = [[]];
  for (const node of selectorParser().astSync(selector).first.nodes)
    if (node.type === "combinator") parts.push([]);
    else parts.at(-1).push(node);
  for (const part of parts.reverse()) {
    const named = part.find(isName);
    if (named) return String(named).trim();
    const either = part.find((node) => node.value === ":is" || node.value === ":where");
    let inside;
    either?.walk((node) => (isName(node) ? !(inside = String(node).trim()) : undefined));
    if (inside) return inside;
  }
}
const stepsOfAnimation = (rule) => rule.parent.type === "atrule" && /keyframes$/.test(rule.parent.name);
function styledNames(root, found) {
  root.walkRules((rule) => {
    if (stepsOfAnimation(rule)) return;
    for (const selector of rule.selectors) {
      const styled = styledName(selector);
      if (styled) found(styled, rule);
    }
  });
}

let homes;
function homesOfNames() {
  if (homes) return homes;
  homes = new Map();
  for (const file of globSync("{app,components}/**/*.css"))
    styledNames(postcss.parse(readFileSync(file, "utf8")), (styled) =>
      homes.set(styled, (homes.get(styled) ?? new Set()).add(path.resolve(file))),
    );
  return homes;
}
const homeName = "itinit/one-home";
const oneHome = stylelint.createPlugin(homeName, (on) => (root, result) => {
  if (!on) return;
  styledNames(root, (styled, node) => {
    const others = [...(homesOfNames().get(styled) ?? [])].filter((file) => file !== root.source.input.file);
    if (others.length)
      stylelint.utils.report({
        ruleName: homeName,
        result,
        node,
        message: `${styled} is also styled in ${path.relative("", others[0])}. Keep all of its styles in one file.`,
      });
  });
});

const commentName = "itinit/no-comments";
const noComments = stylelint.createPlugin(commentName, (on) => (root, result) => {
  if (!on) return;
  root.walkComments((comment) => {
    if (!/^(Outside: |stylelint-)/.test(comment.text))
      stylelint.utils.report({
        ruleName: commentName,
        result,
        node: comment,
        message: "Only a cause outside our code may stand in a comment, as “Outside: …”.",
      });
  });
});

const plainColor = /#[\da-f]{3,8}\b|\b(rgb|hsl|hwb|lab|lch|oklab|oklch)a?\(/i;
const otherTextSize = /(?<![\d.])(?!(0\.(6875|75|8125|875)|1|1\.25|1\.5|2)rem)[\d.]+(rem|px|em)/;

/** @type {import("stylelint").Config} */
const config = {
  extends: ["stylelint-config-recommended"],
  plugins: [maxLines, oneHome, noComments],
  reportDescriptionlessDisables: true,
  reportNeedlessDisables: true,
  reportInvalidScopeDisables: true,
  rules: {
    [name]: true,
    [homeName]: true,
    [commentName]: true,
    "color-named": "never",
    "no-duplicate-selectors": true,
    "selector-class-pattern": [
      /^(?!.*\b(entry|entries|collection|outing|journey|accommodation)\b)/,
      { message: "Use the words in GLOSSARY.md." },
    ],
    "declaration-no-important": true,
    "declaration-property-value-no-unknown": [
      true,
      { ignoreProperties: { "position-visibility": "anchors-visible" } },
    ],
    "declaration-property-value-allowed-list": [
      { "/^(?!--).*radius$/": [/^((var\(--radius(-popup|-pill)?\)|0) ?)+$/, "50%", "inherit"] },
      { message: "Use a --radius token. See Shapes in DESIGN.md." },
    ],
    "declaration-property-value-disallowed-list": [
      { "/^(?!--)/": [plainColor], "/^(font|font-size|--.*place)$/": [otherTextSize] },
      { message: "Use a color from tokens.css and one of the eight text sizes in DESIGN.md." },
    ],
  },
};
export default config;
