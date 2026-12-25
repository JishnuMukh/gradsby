import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: 'tests/e2e',
  outputDir: 'test-results',
  timeout: 45_000,
  fullyParallel: true,
  workers: 4,
  reporter: 'list',
});
