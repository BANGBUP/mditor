import { fileURLToPath } from 'node:url'
import { defineConfig } from 'vite'
import { buildDefines } from './build-info'

// Native (Tauri) build: the platform layer resolves to the Tauri IPC backend.
export default defineConfig({
  clearScreen: false,
  define: buildDefines(),
  server: { port: 1420, strictPort: true },
  resolve: {
    alias: {
      '#platform-impl': fileURLToPath(new URL('./src/platform/tauri.ts', import.meta.url)),
    },
  },
  build: {
    target: 'es2022',
    chunkSizeWarningLimit: 4000,
  },
})
