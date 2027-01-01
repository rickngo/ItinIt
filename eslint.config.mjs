import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTypeScript from "eslint-config-next/typescript";
import comments from "@eslint-community/eslint-plugin-eslint-comments";
import effects from "eslint-plugin-react-you-might-not-need-an-effect";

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

// The browser's own names, and the icon of the type Hotel.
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

const order = {
  selector: "CallExpression[callee.object.property.name='id'][callee.property.name='localeCompare']",
  message: "Use sortById. A language has its own order, and the database goes by the characters.",
};

/** A hook or component that calls this many hooks does more than one thing. */
const mostHooks = 12;
const fewHooks = {
  create(context) {
    const open = [];
    const enter = () => open.push(0);
    const leave = (node) => {
      const count = open.pop();
      if (count > mostHooks)
        context.report({
          node,
          message: `Calls ${count} hooks, and ${mostHooks} is the most. Split it by job.`,
        });
    };
    return {
      ":function": enter,
      ":function:exit": leave,
      "CallExpression[callee.name=/^use[A-Z]/]"() {
        if (open.length) open.push(open.pop() + 1);
      },
    };
  },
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
      ],
    },
  },
  {
    // React Compiler leaves out what it can't handle without a word, and that code redraws needlessly.
    files: ["app/**", "components/**"],
    rules: { "react-hooks/todo": "error", "react-hooks/invariant": "error", "react-hooks/syntax": "error" },
  },
  {
    // Every unexpected error goes through noteProblem, so that alerts need connecting only once.
    files: ["app/**", "components/**", "lib/**"],
    ignores: ["lib/problems.ts"],
    rules: { "no-console": "error" },
  },
  {
    files: ["lib/**"],
    rules: { "no-restricted-syntax": ["error", wording, hours, instants, names, manyInputs, order] },
  },
  {
    // Only the app's own files: following imports into the test database's build overflows the parser.
    files: ["app/**", "components/**", "lib/**"],
    rules: { "import/no-cycle": "error", "@typescript-eslint/no-non-null-assertion": "error" },
  },
  {
    files: ["**/*.{ts,tsx,js,mjs}"],
    rules: { "max-lines": ["error", 500] },
  },
  {
    files: ["app/**", "components/**", "lib/**"],
    plugins: { itinit: { rules: { "few-hooks": fewHooks } } },
    rules: {
      "itinit/few-hooks": "error",
      complexity: ["error", 40],
      "max-lines-per-function": ["error", { max: 250, skipBlankLines: true, skipComments: true }],
    },
  },
  {
    // React Compiler reads only components and hooks.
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
    files: ["app/**", "components/**", "lib/**"],
    ignores: ["app/api/**"],
    rules: {
      "@typescript-eslint/no-restricted-imports": [
        "error",
        {
          paths: [{ name: "@/lib/places", message: "The list of places is large. Ask /api/places." }],
          patterns: [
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
    ignores: ["lib/storage.ts", "components/ui/timers.ts"],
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
    // Playwright's fixtures call their callback "use", like the React hook.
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
