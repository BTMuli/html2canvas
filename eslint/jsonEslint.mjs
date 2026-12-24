import pluginJsonc from "eslint-plugin-jsonc";
import * as parserJsonc from "jsonc-eslint-parser";

const jsonConfig = {
  files: ["**/*.json", ".swcrc"],
  plugins: { jsonc: pluginJsonc },
  languageOptions: { parser: parserJsonc },
  rules: { "jsonc/comma-dangle": ["error", "never"] },
};

const pkgJsonConfig = {
  files: ["package.json"],
  rules: {
    "jsonc/sort-keys": [
      "error",
      {
        pathPattern: "^$",
        order: [
          "name",
          "title",
          "version",
          "description",
          "type",
          "packageManager",
          "scripts",
          "engines",
          "lint-staged",
          "keywords",
          "author",
          "contributors",
          "license",
          "repository",
          "homepage",
          "bugs",
          "main",
          "module",
          "typings",
          "browser",
          "files",
          "publishConfig",
          "dependencies",
          "devDependencies",
        ],
      },
    ],
  },
};

const tscJsonConfig = {
  files: ["**/tsconfig*.json"],
  rules: {
    "jsonc/sort-keys": [
      "error",
      {
        pathPattern: "^$",
        order: [
          "compilerOptions",
          "include",
          "exclude",
          "extends",
          "files",
          "references",
          "typeAcquisition",
        ],
      },
    ],
  },
};

export default [jsonConfig, pkgJsonConfig, tscJsonConfig];
