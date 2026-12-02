import { defineConfig } from 'vitest/config'

export default defineConfig({
  test: {
    environment: 'jsdom',
    include: ['tests/unit/**/*.test.ts'],
    coverage: {
      provider: 'v8',
      include: ['src/**/*.ts'],
      // UI glue that only runs inside the Tauri webview is verified by the app E2E script instead.
      exclude: [
        'src/main.ts',
        'src/app/controller.ts',
        'src/app/images.ts',
        'src/app/links.ts',
        'src/ui/**',
        'src/editor/**',
        'src/ipc/api.ts',
      ],
      thresholds: { lines: 80, functions: 80, branches: 80, statements: 80 },
    },
  },
})
