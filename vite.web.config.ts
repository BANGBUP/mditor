import { fileURLToPath } from 'node:url'
import { defineConfig, type Plugin } from 'vite'
import { viteSingleFile } from 'vite-plugin-singlefile'
import { buildDefines } from './build-info'

// Defence-in-depth for the single-file build (the native app gets an equivalent
// CSP from tauri.conf.json). Script/style must stay 'unsafe-inline' because the
// whole app is inlined into one HTML file and cannot be hash-pinned, but every
// other sink is locked down: no object/base/iframe, no form posts, and images/
// connections restricted. The render path already blocks script injection
// (allowDangerousHtml:false + DOMPurify); this is the backstop.
const CSP = [
  "default-src 'self'",
  "script-src 'unsafe-inline' 'self'",
  "style-src 'unsafe-inline' 'self'",
  "img-src 'self' data: blob: https:",
  "font-src 'self' data:",
  "connect-src 'self'",
  "object-src 'none'",
  "base-uri 'none'",
  "frame-src 'none'",
  "form-action 'none'",
].join('; ')

const injectCsp = (): Plugin => ({
  name: 'mditor-inject-csp',
  transformIndexHtml: (html) => ({
    html,
    tags: [
      { tag: 'meta', attrs: { 'http-equiv': 'Content-Security-Policy', content: CSP }, injectTo: 'head-prepend' },
    ],
  }),
})

// Web build: one self-contained mditor.html (all JS/CSS inlined) that runs in a
// browser with no install. The platform layer resolves to the browser backend.
export default defineConfig({
  clearScreen: false,
  base: './',
  define: buildDefines(),
  plugins: [injectCsp(), viteSingleFile()],
  resolve: {
    alias: {
      '#platform-impl': fileURLToPath(new URL('./src/platform/web/index.ts', import.meta.url)),
    },
  },
  build: {
    target: 'es2022',
    outDir: 'dist-web',
    assetsInlineLimit: 100_000_000,
    chunkSizeWarningLimit: 100_000,
    cssCodeSplit: false,
  },
})
