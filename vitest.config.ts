import { fileURLToPath } from 'node:url'
import { defineConfig } from 'vitest/config'

export default defineConfig({
  resolve: {
    alias: {
      '#platform-impl': fileURLToPath(new URL('./src/platform/tauri.ts', import.meta.url)),
    },
  },
  test: {
    environment: 'jsdom',
    include: ['tests/unit/**/*.test.ts'],
    // Existing assertions are written against the Korean UI text.
    setupFiles: ['tests/unit/setup-locale.ts'],
    coverage: {
      provider: 'v8',
      include: ['src/**/*.ts'],
      // UI glue that only runs inside the Tauri webview or the browser is
      // verified by the app E2E script / manual run instead.
      exclude: [
        'src/main.ts',
        'src/app/controller.ts',
        'src/app/images.ts',
        'src/app/links.ts',
        'src/ui/**',
        'src/editor/**',
        'src/platform/tauri.ts',
        'src/platform/index.ts',
        'src/platform/web/index.ts',
      ],
      thresholds: { lines: 80, functions: 80, branches: 80, statements: 80 },
    },
  },
})
