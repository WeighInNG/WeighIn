import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    dir: "test",
    coverage: {
      provider: "v8",
      include: ["src/**/*.ts"],
      reporter: ["text", "text-summary", "json-summary"],
    },
  },
});
