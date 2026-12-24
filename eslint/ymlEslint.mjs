import pluginYml from "eslint-plugin-yml";
import * as ymlParser from "yaml-eslint-parser";

export default {
  files: ["**/*.yml", "**/*.yaml"],
  plugins: { yml: pluginYml },
  languageOptions: {
    parser: ymlParser,
    parserOptions: { defaultYAMLVersion: "1.2", extraFileExtensions: [".yaml", ".yml"] },
  },
  rules: {
    "yml/indent": ["error", 2],
    "yml/key-spacing": ["error"],
    "yml/quotes": ["error", { prefer: "double", avoidEscape: true }],
    "yml/sort-keys": ["error", "asc"],
  },
};
