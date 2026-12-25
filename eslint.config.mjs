import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTypeScript from "eslint-config-next/typescript";
import comments from "@eslint-community/eslint-plugin-eslint-comments";
import effects from "eslint-plugin-react-you-might-not-need-an-effect";

const accessibility = nextVitals.find((config) => config.plugins?.["jsx-a11y"]).plugins["jsx-a11y"];
const component = ":matches(FunctionDeclaration, VariableDeclarator)[id.name=/^[A-Z]/]";
const effect = "CallExpression[callee.name=/^use(Layout|Insertion)?Effect$/]";

export default defineConfig([
  ...nextVitals,
  ...nextTypeScript,
  {
    files: ["**/*.ts", "**/*.tsx"],
    languageOptions: { parserOptions: { projectService: true } },
    rules: {
      // A forgotten promise hides its error. Event handlers and timers may be async.
      "@typescript-eslint/no-floating-promises": "error",
      "@typescript-eslint/no-misused-promises": ["error", { checksVoidReturn: false }],
      "@typescript-eslint/no-unused-vars": ["error", { argsIgnorePattern: "^_", varsIgnorePattern: "^_" }],
      "react-hooks/exhaustive-deps": "error",
      // Without a default, a switch must name every choice, so a new one fails wherever it is forgotten.
      "@typescript-eslint/switch-exhaustiveness-check": [
        "error",
        { considerDefaultExhaustiveForUnions: false, requireDefaultForNonUnion: true },
      ],
    },
  },
  {
    plugins: { comments },
    rules: {
      "comments/require-description": ["error", { ignore: ["eslint-enable"] }],
      "comments/no-unlimited-disable": "error",
    },
    linterOptions: { reportUnusedDisableDirectives: "error" },
  },
  {
    files: ["app/**/*.tsx", "components/**/*.tsx"],
    rules: {
      ...accessibility.flatConfigs.recommended.rules,
      // It doesn't know aria-description, which every element supports since ARIA 1.3.
      "jsx-a11y/role-supports-aria-props": "off",
      // Forms and pop-ups open because the traveler asked for them, and typing goes there next.
      "jsx-a11y/no-autofocus": "off",
      // A container may follow the keys pressed on the controls inside it.
      "jsx-a11y/no-static-element-interactions": [
        "error",
        { handlers: ["onClick", "onMouseDown", "onMouseUp"] },
      ],
      "jsx-a11y/no-noninteractive-element-interactions": [
        "error",
        { handlers: ["onClick", "onMouseDown", "onMouseUp"] },
      ],
      // The calendar scrolls, so arrow keys need to reach it.
      "jsx-a11y/no-noninteractive-tabindex": ["error", { roles: ["tabpanel", "region"], tags: [] }],
    },
  },
  {
    files: ["app/**", "components/**"],
    ...effects.configs.strict,
  },
  {
    files: ["app/**", "components/**"],
    rules: {
      "no-restricted-syntax": [
        "error",
        {
          selector: `${component} ${effect}`,
          message: "Put it in a small named hook that connects to the browser or the server.",
        },
        {
          selector: `${effect} > :matches(Identifier, ArrowFunctionExpression[body.type=/^(Chain|Call)Expression$/]).arguments`,
          message: "Give the effect a body. React would take what the call returns for its cleanup.",
        },
        {
          selector: "JSXOpeningElement[name.name=/^[a-z]/] > JSXAttribute[name.name='title']",
          message: "Use data-hint, which shows on hover and focus.",
        },
      ],
    },
  },
  {
    // Only the app's own files: following imports into the test database's build overflows the parser.
    files: ["app/**", "components/**", "lib/**"],
    rules: { "import/no-cycle": "error" },
  },
  {
    // A longer file is doing more than one job. Tests may be longer.
    files: ["**/*.{ts,tsx,js,mjs}"],
    ignores: ["tests/**"],
    rules: { "max-lines": ["error", 500] },
  },
  {
    // Trip rules stay independent of the screens that use them.
    files: ["lib/**"],
    rules: {
      "no-restricted-imports": [
        "error",
        { patterns: ["@/components/*", "**/components/*", "@/app/*", "**/app/*"] },
      ],
    },
  },
  {
    // Playwright's fixtures call their callback "use", like the React hook.
    files: ["tests/**"],
    rules: { "react-hooks/rules-of-hooks": "off" },
  },
  globalIgnores([
    ".next/**",
    "next-env.d.ts",
    ".claude/**",
    ".agents/**",
    "test-results/**",
    "playwright-report/**",
  ]),
]);
