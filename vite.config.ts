import path from "node:path";
import { fileURLToPath } from "node:url";
import { defineConfig } from "vite-plus";
const __dirname = path.dirname(fileURLToPath(import.meta.url));
export default defineConfig({
  test: {
    environment: "node",
    include: ["apps/api/src/**/*.test.ts"],
    coverage: {
      provider: "v8",
      reporter: ["text", "html"],
    },
  },
  lint: {
    ignorePatterns: [
      "**/dist/**",
      "**/node_modules/**",
      "**/coverage/**",
      "apps/web/src/generated/**",
      "**/*.vue",
    ],
    options: {
      typeAware: false,
    },
    categories: {
      correctness: "error",
      suspicious: "error",
      perf: "off",
      pedantic: "off",
      style: "off",
    },
    plugins: ["typescript", "import", "unicorn"],
    rules: {
      "no-console": ["error", { allow: ["warn", "error", "info", "log"] }],
      "no-unused-vars": "error",
      "no-explicit-any": "error",
      "import/first": "error",
      "import/no-duplicates": "error",
      "import/no-named-export": "off",
      "import/prefer-default-export": "off",
      "import/no-unassigned-import": "off",
      "no-await-in-loop": "off",
    },
  },
  fmt: {
    ignorePatterns: [
      "**/dist/**",
      "**/node_modules/**",
      "**/coverage/**",
      "apps/web/src/generated/**",
    ],
    configPath: path.join(__dirname, "oxfmt.json"),
  },
});
