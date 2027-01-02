import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTypeScript from "eslint-config-next/typescript";
import comments from "@eslint-community/eslint-plugin-eslint-comments";
import effects from "eslint-plugin-react-you-might-not-need-an-effect";
import itinit from "./lint/rules.mjs";

const accessibility = nextVitals.find((config) => config.plugins?.["jsx-a11y"]).plugins["jsx-a11y"];
const component = ":matches(FunctionDeclaration, VariableDeclarator)[id.name=/^[A-Z]/]";
const timers = ["setTimeout", "setInterval", "requestAnimationFrame", "requestIdleCallback"];
const timer =
  "Act when the page has changed, not after a guess. For a real pause, use useTimer or components/ui/timers.";
const effect = "CallExpression[callee.name=/^use(Layout|Insertion)?Effect$/]";

const oldWord = String.raw`/(^|\s)(?<!hotel )(splits?|journeys?|accommodations?|hotels|alternatives?)(?=[\s.,:;·]|$)/i`;
const wording = {
  selector: `:matches(JSXText[value=${oldWord}], Literal[value=${oldWord}][value=/\\s/], TemplateElement[value.raw=${oldWord}][value.raw=/\\s/])`,
  message: "Travelers read the words in GLOSSARY.md: separate plans, transport, stay, place to stay, option.",
};

const clock = "CallExpression[callee.name=/^(formatTime|clockLabel|endpointLabel)$/]";
const instants = {
  selector: "Property[key.name='instant'] CallExpression[callee.property.name='toISOString']",
  message:
    "Use instantOf. The database writes times without milliseconds, and saved plans are compared as text.",
};
const hours = {
  selector: [
    `BinaryExpression[left.right.value=' – '] > ${clock}.right`,
    `TemplateLiteral:has(> TemplateElement[value.raw=' – ']) > ${clock}`,
    `JSXElement:has(> JSXText[value=/^\\s*–\\s*$/]) > JSXExpressionContainer > ${clock}`,
  ].join(", "),
  message: "Write times from and to with hoursLabel or periodLabel, as on the cards.",
};

const kept = "entries|getEntriesByType|getEntriesByName|fromEntries|Hotel";
const manyInputs = {
  selector: "ObjectPattern.params[properties.length>16], :function[params.length>7]",
  message:
    "It takes more than 16 inputs. Split what it does first. Group only what always belongs together, such as a place and its time.",
};
const names = {
  selector: [
    String.raw`Identifier[name=/entr(y|ies)|collection|accommodation|hotel|journey|splits?($|[A-Z])|alternative|outing/i]:not([name=/^(${kept})$/]):not(MemberExpression > .property):not(Property > .key)`,
    String.raw`ImportDeclaration > Literal[value=/\/[^\/]*(entr(y|ies)|collection|accommodation|hotel|journey|split|alternative)[^\/]*$/i]`,
    "JSXAttribute[name.name='className'] Literal[value=/\\b(entry|entries|collection|outing|journey)\\b/]",
  ].join(", "),
  message:
    "Use the words in GLOSSARY.md: item, visit, stay, place to stay, library, transport, leg, separate plans, option.",
};

const lowered = "CallExpression[callee.property.name=/^to(Locale)?LowerCase$/]";
const sameNames = {
  selector: `BinaryExpression[operator=/^[!=]==$/] > ${lowered}`,
  message: "Use sameName or nameKey, which also leave out spaces around a name.",
};

const order = {
  selector: "CallExpression[callee.object.property.name='id'][callee.property.name='localeCompare']",
  message: "Use sortById. A language has its own order, and the database goes by the characters.",
};

const wholeFolders = {
  regex: "/(model|planning)/(?!asId$)",
  message: "Import from the folder itself: @/lib/model or @/lib/planning.",
};

export default defineConfig([
  ...nextVitals,
  ...nextTypeScript,
  {
    files: ["**/*.ts", "**/*.tsx"],
    languageOptions: { parserOptions: { projectService: true } },
    rules: {
      "@typescript-eslint/no-floating-promises": "error",
      "@typescript-eslint/no-misused-promises": ["error", { checksVoidReturn: false }],
      "@typescript-eslint/no-unused-vars": ["error", { argsIgnorePattern: "^_", varsIgnorePattern: "^_" }],
      "react-hooks/exhaustive-deps": "error",
      "no-empty": ["error", { allowEmptyCatch: false }],
      "@typescript-eslint/switch-exhaustiveness-check": [
        "error",
        { considerDefaultExhaustiveForUnions: false, requireDefaultForNonUnion: true },
      ],
    },
  },
  {
    files: ["app/**/*.{ts,tsx}", "components/**/*.{ts,tsx}", "lib/**/*.ts"],
    rules: {
      "@typescript-eslint/no-unsafe-assignment": "error",
      "@typescript-eslint/no-unsafe-member-access": "error",
      "@typescript-eslint/no-unsafe-argument": "error",
      "@typescript-eslint/no-unsafe-return": "error",
      "@typescript-eslint/no-unsafe-call": "error",
      "@typescript-eslint/no-unnecessary-condition": "error",
      "@typescript-eslint/use-unknown-in-catch-callback-variable": "error",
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
      // Outside: The plugin doesn't know aria-description, which every element supports since ARIA 1.3.
      "jsx-a11y/role-supports-aria-props": "off",
      "jsx-a11y/no-autofocus": "off",
      "jsx-a11y/label-has-associated-control": ["error", { controlComponents: ["DateInput"] }],
      "jsx-a11y/no-static-element-interactions": [
        "error",
        { handlers: ["onClick", "onMouseDown", "onMouseUp"] },
      ],
      "jsx-a11y/no-noninteractive-element-interactions": [
        "error",
        { handlers: ["onClick", "onMouseDown", "onMouseUp"] },
      ],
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
          selector: "CallExpression[callee.property.name='click'][arguments.length=0]",
          message: "Call what the click does.",
        },
        {
          selector:
            ":matches(JSXIdentifier[name=/^on(Transition|Animation)End$/], Literal[value=/^(transition|animation)end$/], MemberExpression[property.name='finished'])",
          message: timer,
        },
        {
          selector: "CallExpression[callee.name='start'] > Literal.arguments[value=0]",
          message: timer,
        },
        {
          selector: "JSXOpeningElement[name.name=/^[a-z]/] > JSXAttribute[name.name='title']",
          message: "Use data-hint, which shows on hover and focus.",
        },
        {
          selector: "JSXAttribute[name.name='popover'] > Literal[value='auto']",
          message:
            "Use manual with menuRef or connectMenu. A browser closes an auto one behind a dialog, also behind Send feedback.",
        },
        wording,
        hours,
        instants,
        names,
        manyInputs,
        order,
        sameNames,
      ],
    },
  },
  {
    // Outside: React Compiler leaves out what it can't handle without a word.
    files: ["app/**", "components/**"],
    rules: { "react-hooks/todo": "error", "react-hooks/invariant": "error", "react-hooks/syntax": "error" },
  },
  {
    files: ["app/**", "components/**", "lib/**"],
    ignores: ["lib/problems.ts"],
    rules: { "no-console": "error" },
  },
  {
    files: ["lib/**"],
    rules: {
      "no-restricted-syntax": ["error", wording, hours, instants, names, manyInputs, order, sameNames],
    },
  },
  {
    // Outside: Following imports into the build of the test database overflows the parser.
    files: ["app/**", "components/**", "lib/**"],
    rules: { "import/no-cycle": "error", "@typescript-eslint/no-non-null-assertion": "error" },
  },
  {
    files: ["**/*.{ts,tsx,js,mjs,mts}"],
    plugins: { itinit },
    rules: { "max-lines": ["error", 500], "itinit/no-comments": "error" },
  },
  {
    files: ["lib/cloud/functions.ts"],
    rules: { "itinit/no-comments": "off" },
  },
  {
    files: ["app/**/*.tsx", "components/**/*.tsx"],
    ignores: ["components/ui/fields/DateInput.tsx"],
    rules: { "itinit/shared-dates": "error" },
  },
  {
    files: ["app/**", "components/**", "lib/**"],
    rules: {
      "itinit/few-hooks": "error",
      "itinit/few-inputs": "error",
      complexity: ["error", 40],
      "max-lines-per-function": ["error", { max: 250, skipBlankLines: true, skipComments: true }],
    },
  },
  {
    // Outside: React Compiler reads only components and hooks.
    files: ["app/**/*.ts", "components/**/*.ts"],
    ignores: ["**/use[A-Z]*"],
    rules: {
      "no-restricted-imports": [
        "error",
        { patterns: [{ group: ["**/attempt"], message: "Here, use try, catch and finally." }] },
      ],
    },
  },
  {
    files: ["lib/**"],
    rules: {
      "no-restricted-imports": [
        "error",
        { patterns: ["@/components/*", "**/components/*", "@/app/*", "**/app/*"] },
      ],
    },
  },
  {
    files: ["app/api/**"],
    rules: { "@typescript-eslint/no-restricted-imports": ["error", { patterns: [wholeFolders] }] },
  },
  {
    files: ["app/**", "components/**", "lib/**"],
    ignores: ["app/api/**"],
    rules: {
      "@typescript-eslint/no-restricted-imports": [
        "error",
        {
          paths: ["places", "findAirports", "suggestedPlaces"].map((file) => ({
            name: "@/lib/" + file,
            message: "The lists of places are large. Ask /api/places.",
          })),
          patterns: [
            wholeFolders,
            {
              regex: "^(?!\\./globals\\.css$).*\\.css$",
              message:
                "Add it to app/globals.css. Styles loaded in pieces replace each other in another order.",
            },
          ],
        },
      ],
    },
  },
  {
    files: ["app/**", "components/**", "lib/**"],
    ignores: ["lib/storage.ts", "components/ui/timers.ts", "components/ui/hooks/useResize.ts"],
    rules: {
      "no-restricted-globals": [
        "error",
        ...["localStorage", "sessionStorage"].map((name) => ({
          name,
          message: "A browser can block it. Use lib/storage, which copes with that.",
        })),
        ...timers.map((name) => ({ name, message: timer })),
        { name: "ResizeObserver", message: "Use useResize or watchSize." },
      ],
      "no-restricted-properties": [
        "error",
        ...["window", "globalThis"].flatMap((object) =>
          timers.map((property) => ({ object, property, message: timer })),
        ),
      ],
    },
  },
  {
    // Outside: Playwright's fixtures call their callback "use", like the React hook.
    files: ["tests/app.ts", "tests/*.spec.ts"],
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
