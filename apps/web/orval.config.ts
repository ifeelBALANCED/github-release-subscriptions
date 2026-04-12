import { defineConfig } from "orval";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { execSync } from "node:child_process";
import { readdirSync, readFileSync, writeFileSync, statSync } from "node:fs";
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const inputTarget =
  process.env.ORVAL_OPENAPI_INPUT ?? path.resolve(__dirname, "../../contracts/openapi.yaml");
const generatedDir = path.resolve(__dirname, "./src/generated");
function stripJsExtensions(dir: string): void {
  for (const entry of readdirSync(dir)) {
    const full = path.join(dir, entry);
    if (statSync(full).isDirectory()) {
      stripJsExtensions(full);
      continue;
    }
    if (!full.endsWith(".ts")) continue;
    const src = readFileSync(full, "utf8");
    const next = src.replace(/(from "\.\.?\/[^"]*)\.js"/g, '$1"');
    if (next !== src) writeFileSync(full, next);
  }
}
function runFormatter(): void {
  try {
    execSync("bunx vp fmt", { cwd: path.resolve(__dirname, "../.."), stdio: "ignore" });
  } catch {}
}
export default defineConfig({
  "release-notifier": {
    input: {
      target: inputTarget,
    },
    output: {
      mode: "tags-split",
      target: "./src/generated/api.ts",
      schemas: "./src/generated/model",
      client: "vue-query",
      mock: false,
      override: {
        mutator: {
          path: "./src/api/orval-mutator.ts",
          name: "customFetch",
        },
        fetch: {
          includeHttpResponseReturnType: false,
        },
      },
    },
    hooks: {
      afterAllFilesWrite: () => {
        stripJsExtensions(generatedDir);
        runFormatter();
      },
    },
  },
});
