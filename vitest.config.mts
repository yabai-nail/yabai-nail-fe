import { fileURLToPath, URL } from "node:url";
import { configDefaults, defineConfig } from "vitest/config";

export default defineConfig({
  resolve: {
    alias: {
      "@": fileURLToPath(new URL("./src", import.meta.url)),
    },
  },
  test: {
    // e2e/ holds the Playwright full-stack suite (pnpm e2e:local), not unit tests.
    exclude: [...configDefaults.exclude, "e2e/**"],
    server: {
      deps: {
        // next-intl's navigation build imports `next/navigation` without an
        // extension, which Node's ESM loader cannot resolve (next has no
        // exports map). Inlined, Vite resolves it as the Next bundler does.
        inline: ["next-intl"],
      },
    },
  },
});
