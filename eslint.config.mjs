import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTypeScript from "eslint-config-next/typescript";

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
      // It doesn't know aria-description, which every element supports since ARIA 1.3.
      "jsx-a11y/role-supports-aria-props": "off",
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
  // The prototypes in docs are kept as they were approved.
  globalIgnores([
    ".next/**",
    "next-env.d.ts",
    "docs/**",
    ".claude/**",
    ".agents/**",
    "test-results/**",
    "playwright-report/**",
  ]),
]);
