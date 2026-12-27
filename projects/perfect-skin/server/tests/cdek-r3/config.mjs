import { fileURLToPath } from 'node:url'
const base = fileURLToPath(new URL('../../', import.meta.url))
export default {
 root: base,
 envDir: fileURLToPath(new URL('.', import.meta.url)),
 resolve: { alias: {
  vitest: base + 'node_modules/vitest/dist/index.js',
  '@': fileURLToPath(new URL('../../../client/src', import.meta.url)),
 } },
 esbuild: { jsx: 'automatic' },
 test: { environment: 'node', include: ['tests/cdek-r3/*.test.ts'], fileParallelism: false, pool:'forks', poolOptions:{forks:{singleFork:true}} },
}
