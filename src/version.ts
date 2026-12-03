// Injected at build time by Vite's `define` (see vite.config.ts / vite.web.config.ts).
// The typeof guards keep this working under vitest, where define is absent.
declare const __APP_VERSION__: string
declare const __BUILD_TIME__: string

export const APP_VERSION: string = typeof __APP_VERSION__ === 'undefined' ? '0.0.0' : __APP_VERSION__
export const BUILD_TIME: string = typeof __BUILD_TIME__ === 'undefined' ? '' : __BUILD_TIME__

/** Short label for the status bar, e.g. `v0.2.0 · 2026-12-03 11:20 UTC`. */
export function versionLabel(): string {
  return BUILD_TIME ? `v${APP_VERSION} · ${BUILD_TIME}` : `v${APP_VERSION}`
}
