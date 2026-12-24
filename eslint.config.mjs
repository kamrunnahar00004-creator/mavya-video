import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  // Override default ignores of eslint-config-next.
  globalIgnores([
    // Default ignores of eslint-config-next:
    ".next/**",
    "out/**",
    "build/**",
    "next-env.d.ts",
    // Check scripts (CommonJS test harnesses) and agent skills are not app code (2026-12-24: lint gates src/ + render/).
    "scripts/**",
    ".claude/**",
    // Local-only demo pages, never committed.
    "src/app/design-demo/**",
    "public/design-demo/**",
    "public/phone-demo/**",
  ]),
]);

export default eslintConfig;
