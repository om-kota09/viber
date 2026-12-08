import { fileURLToPath } from "node:url";
import { configDefaults, defineConfig } from "vitest/config";

export default defineConfig({
  resolve: {
    alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) },
  },
  test: {
    // A component file's first test also loads React and jsdom: 1–3 s while the laptop is busy
    // (dev server, browser), which sometimes crossed the 5 s default and failed at random. 15 s
    // still catches a test that really hangs.
    testTimeout: 15_000,
    setupFiles: ["./src/test/setup.ts"],
    // e2e/ holds the Playwright tests, which run in a real browser with `npm run e2e`.
    exclude: [...configDefaults.exclude, "e2e/**"],
  },
});
