import { defineConfig } from 'vitest/config'

// Isolated payment/delegate fixtures only. Never load .env or integration setup.
export default defineConfig({ envDir: false, test: { environment: 'node', fileParallelism: false,
  pool: 'forks', maxWorkers: 1 } })
