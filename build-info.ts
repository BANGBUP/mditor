import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

/** Build-time constants injected via Vite `define`: app version and build time. */
export function buildDefines(): Record<string, string> {
  const pkg = JSON.parse(readFileSync(fileURLToPath(new URL('./package.json', import.meta.url)), 'utf8')) as {
    version: string
  }
  const stamp = `${new Date().toISOString().slice(0, 16).replace('T', ' ')} UTC`
  return {
    __APP_VERSION__: JSON.stringify(pkg.version),
    __BUILD_TIME__: JSON.stringify(stamp),
  }
}
