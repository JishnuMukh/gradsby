import { defineConfig } from 'vitest/config';
import { WxtVitest } from 'wxt/testing/vitest-plugin';

export default defineConfig({
  plugins: [WxtVitest()],
  test: {
    include: ['tests/unit/**/*.test.{ts,tsx}'],
    environment: 'happy-dom',
    // The random-plan and truncated-page tests run hundreds of cases and slow down on a busy machine.
    testTimeout: 20_000,
  },
});
