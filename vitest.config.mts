import { fileURLToPath, URL } from "node:url";
import { defineConfig } from "vitest/config";

export default defineConfig({
  resolve: {
    alias: {
      "@": fileURLToPath(new URL("./src", import.meta.url)),
    },
  },
  test: {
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
