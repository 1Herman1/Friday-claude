import { defineConfig } from 'vitest/config'
import { fileURLToPath } from 'node:url'

// Dedicated offline selection: do not load the default config that reads .env.
export default defineConfig({
  envDir: fileURLToPath(new URL('.', import.meta.url)),
  resolve: { alias: { '@': fileURLToPath(new URL('../../../client/src', import.meta.url)) } },
  esbuild: { jsx: 'automatic' },
  test: {
    environment: 'node',
    include: ['src/test/cdek-*.unit.test.ts', '../client/tests/cdek-manual-panel.test.tsx'],
    fileParallelism: false,
    pool: 'forks',
    poolOptions: { forks: { singleFork: true } },
  },
})
