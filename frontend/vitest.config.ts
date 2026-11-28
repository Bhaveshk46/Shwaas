import { defineConfig } from "vitest/config";
import path from "path";

export default defineConfig({
  oxc: {
    jsx: {
      runtime: "automatic",
    },
  },
  test: {
    environment: "jsdom",
    globals: true,
    setupFiles: ["./src/tests/setup.ts"],
    exclude: ["node_modules/**", "e2e/**"],
    coverage: {
      provider: "v8",
      reporter: ["text", "json-summary", "lcov"],
      include: [
        "src/components/aqi/**",
        "src/components/plan/**",
        "src/components/profile/**",
        "src/components/community/CommunityHeroStats.tsx",
        "src/components/community/PledgeTracker.tsx",
        "src/hooks/useI18n.tsx",
        "src/lib/motion.ts",
      ],
      exclude: ["src/tests/**"],
      thresholds: {
        lines: 80,
        statements: 80,
      },
    },
  },
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "./src"),
    },
  },
});
