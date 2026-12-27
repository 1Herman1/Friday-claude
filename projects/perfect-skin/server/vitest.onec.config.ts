import { defineConfig } from 'vitest/config'

// Only the isolated exchange fixture; never load .env or integration setup.
export default defineConfig({
  envDir: false,
  test: {
    include: [
      'src/test/exchange-1c.staged.unit.test.ts',
      'src/test/import-prices.plan.test.ts',
      'src/test/import-prices.retail.unit.test.ts',
    ],
    environment: 'node',
    fileParallelism: false,
    pool: 'forks',
    poolOptions: { forks: { singleFork: true } },
  },
})
