import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    include: ['lib/**/*.test.ts'],
    // Pin a timezone that observes DST so date math is tested against 23- and
    // 25-hour local days, independent of the machine running the suite.
    env: { TZ: 'America/New_York' },
  },
});
