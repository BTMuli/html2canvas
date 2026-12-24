import { defineConfig } from "eslint/config";
import eslintConfigPrettier from "eslint-config-prettier/flat";
import prettierPlugin from "eslint-plugin-prettier";
import typescriptEslintPlugin from "@typescript-eslint/eslint-plugin";
import typescriptParser from "@typescript-eslint/parser";

import eslintConfigJson from "./eslint/jsonEslint.mjs";
import eslintConfigYml from "./eslint/ymlEslint.mjs";

export default defineConfig([
  {
    ignores: [
      ".github/**",
      ".idea/**",
      ".vscode/**",
      ".husky/_/**",
      "node_modules/**",
      "dist/**",
      "build/**",
      "tmp/**",
      "results/**",
      "pnpm-lock.yaml",
      "tests/reftests/**",
      "tests/assets/**",
      "examples/**",
    ],
  },
  {
    files: ["**/*.{js,mjs,cjs,ts}"],
    plugins: { prettier: prettierPlugin },
    rules: { "prettier/prettier": "error" },
  },
  {
    files: ["**/*.ts"],
    languageOptions: { parser: typescriptParser },
  },
  {
    files: ["src/**/*.ts"],
    languageOptions: {
      parserOptions: {
        ecmaVersion: 2018,
        project: "./tsconfig.json",
        sourceType: "module",
      },
    },
    plugins: { "@typescript-eslint": typescriptEslintPlugin },
    rules: {
      ...typescriptEslintPlugin.configs.recommended.rules,
      "no-console": ["error", { allow: ["warn", "error"] }],
      "@typescript-eslint/explicit-member-accessibility": ["error", { accessibility: "no-public" }],
      "@typescript-eslint/explicit-function-return-type": "off",
      "@typescript-eslint/no-unused-vars": "off",
      "@typescript-eslint/no-use-before-define": "off",
      "no-unused-vars": "off",
    },
  },
  ...eslintConfigJson,
  eslintConfigYml,
  eslintConfigPrettier,
]);
