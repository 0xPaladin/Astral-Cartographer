import { fileURLToPath, URL } from "node:url";
import { configDefaults, defineConfig } from "vitest/config";

export default defineConfig({
  resolve: {
    alias: {
      "@": fileURLToPath(new URL("./src", import.meta.url)),
      "@orogen": fileURLToPath(new URL("./vendor/orogen", import.meta.url)),
      "virtual:latest-update": fileURLToPath(new URL("./tests/latest-update.stub.ts", import.meta.url))
    }
  },
  test: {
    root: "./src",
    setupFiles: ["./test-setup.ts"],
    environment: "node",
    testTimeout: 10000,
    // *.dom.test.ts needs a real DOM (querySelector, createElementNS, ...) that the node
    // environment's minimal document/Element stubs (test-setup.ts) don't provide - those run
    // only under vitest.browser.config.ts.
    // *.scenarios.test.ts generate real maps and take most of the run - vitest.scenarios.config.ts runs them
    exclude: [...configDefaults.exclude, "**/*.dom.test.ts", "**/*.scenarios.test.ts"]
  }
});
