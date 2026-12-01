import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    include: ["tests/rules/**/*.test.ts", "tests/integration/**/*.test.ts"],
    environment: "node",
    fileParallelism: false,
    env: { METADATA_SERVER_DETECTION: "none" },
    testTimeout: 20000,
  },
});
