import { defineConfig, loadEnv } from 'vite'
import react from '@vitejs/plugin-react'
import path from 'path'
import { entryRecovery } from './build/entryRecovery'

export default defineConfig(({ mode }) => ({
  plugins: [react(), entryRecovery()],
  build: {
    rollupOptions: {
      output: {
        // Keep the side effect ahead of App's shared static dependencies.
        manualChunks: (process.env.VITE_API_MODE ?? loadEnv(mode, process.cwd(), 'VITE_API_MODE').VITE_API_MODE) === 'snapshot'
          ? id => /\/src\/(snapshot-bootstrap|lib\/snapshot-transport)\.ts$/.test(id) ? 'snapshot-bootstrap' : undefined
          : undefined,
      },
    },
    modulePreload: {
      // Speculative JS failures can poison WebKit's module map.
      resolveDependencies: (_url, dependencies, { hostType }) => hostType === 'js'
        ? dependencies.filter(dependency => dependency.endsWith('.css'))
        : dependencies,
    },
  },
  server: {
    port: 5173,
    strictPort: false,
  },
  resolve: {
    alias: {
      '@': path.resolve(__dirname, './src'),
      '@ps/shared': path.resolve(__dirname, '../shared/src'),
    },
  },
}))
