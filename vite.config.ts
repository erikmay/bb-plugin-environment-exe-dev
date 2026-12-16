import { defineConfig } from "vite-plus"

export default defineConfig({
  fmt: {
    semi: false,
    printWidth: 140,
    trailingComma: "none",
    ignorePatterns: ["dist/**"]
  },
  lint: {
    options: { typeAware: true, typeCheck: true },
    ignorePatterns: ["dist/**"],
    rules: {
      "typescript/ban-ts-comment": "error",
      "typescript/no-explicit-any": "error",
      "typescript/no-unsafe-argument": "error",
      "typescript/no-unsafe-assignment": "error",
      "typescript/no-unsafe-call": "error",
      "typescript/no-unsafe-member-access": "error",
      "typescript/no-unsafe-return": "error",
      "typescript/no-unsafe-type-assertion": "error"
    }
  },
  test: {
    globalSetup: ["@get-bb/plugin-sdk/testing/vitest-global-setup"],
    exclude: ["dist/**", "node_modules/**", "test/live/**"]
  }
})
