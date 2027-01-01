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

const plainColor = /#[\da-f]{3,8}\b|\b(rgb|hsl|hwb|lab|lch|oklab|oklch)a?\(/i;
const otherTextSize = /(?<![\d.])(?!(0\.(6875|75|8125|875)|1|1\.25|1\.5|2)rem)[\d.]+(rem|px|em)/;

/** @type {import("stylelint").Config} */
const config = {
  extends: ["stylelint-config-recommended"],
  plugins: [maxLines],
  reportDescriptionlessDisables: true,
  reportNeedlessDisables: true,
  reportInvalidScopeDisables: true,
  rules: {
    [name]: true,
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
    // Which of two equal rules wins depends on the order of the files, which this can't see.
    "no-descending-specificity": null,
  },
};
export default config;
