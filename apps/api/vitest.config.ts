import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    environment: 'node',
    include: ['tests/**/*.test.ts'],
    coverage: {
      provider: 'v8',
      include: ['src/lib/**/*.ts', 'src/routes/**/*.ts', 'src/worker/**/*.ts'],
      reporter: ['text', 'lcov'],
      // A floor, not a target. Most route and worker code needs a live
      // database and GitHub credentials, so it is exercised by the Playwright
      // suite and the manual drill rather than by unit tests. The thresholds
      // still catch a change that drops tested logic on the floor.
      thresholds: {
        statements: 22,
        branches: 60,
        functions: 45,
        lines: 22,
      },
    },
  },
});
