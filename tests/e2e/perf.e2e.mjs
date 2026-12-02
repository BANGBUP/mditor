// Measures open time and typing latency of the real exe for generated documents.
// Usage: node tests/e2e/perf.e2e.mjs <path-to-mditor.exe> <work-dir> [sizesInKB...]
import { chromium } from 'playwright-core'
import { spawn } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'
import { setTimeout as sleep } from 'node:timers/promises'

const [exe, workDir, ...sizeArgs] = process.argv.slice(2)
const sizes = (sizeArgs.length ? sizeArgs : ['250', '1000', '2000', '3000']).map(Number)
const PORT = 9335

function generate(kb) {
  const section = (i) =>
    [
      `## 섹션 ${i}`,
      '',
      `이 문단은 **성능 측정**용 문단입니다. *기울임*과 \`코드\`, [링크](https://example.com/${i})가 섞여 있습니다. 한글과 English text가 함께 있습니다.`,
      '',
      '- 첫째 항목',
      '- 둘째 항목',
      '  - 중첩 항목',
      '',
      '| 열 A | 열 B |',
      '|---|---|',
      `| ${i} | 값 |`,
      '',
      ...(process.env.NOCODE ? [] : ['```js', `const value${i} = ${i} * 2`, '```', '']),
    ].join('\n')
  const parts = []
  let length = 0
  for (let i = 0; length < kb * 1024; i++) {
    const s = section(i)
    parts.push(s)
    length += Buffer.byteLength(s)
  }
  return `# 큰 문서\n\n${parts.join('\n')}`
}

fs.mkdirSync(workDir, { recursive: true })
for (const kb of sizes) {
  const file = path.join(workDir, `perf-${kb}kb.md`)
  fs.writeFileSync(file, generate(kb))
  const started = Date.now()
  const child = spawn(exe, [file], {
    env: { ...process.env, WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS: `--remote-debugging-port=${PORT}` },
    stdio: 'ignore',
  })
  let browser
  try {
    for (let i = 0; i < 60 && !browser; i++) {
      await sleep(250)
      browser = await chromium.connectOverCDP(`http://127.0.0.1:${PORT}`).catch(() => undefined)
    }
    const page = browser.contexts()[0].pages()[0]
    await page.waitForFunction(() => document.querySelector('.ProseMirror h2, .source-root .cm-editor'), null, { timeout: 120000 })
    const openMs = Date.now() - started
    const mode = (await page.locator('.source-root').count()) ? 'source' : 'wysiwyg'
    await page.locator('.ProseMirror p, .source-root .cm-line').first().click()
    const latency = await page.evaluate(async () => {
      const samples = []
      const target = document.activeElement
      for (let i = 0; i < 20; i++) {
        const t0 = performance.now()
        document.execCommand('insertText', false, '가')
        await new Promise((r) => requestAnimationFrame(() => r()))
        samples.push(performance.now() - t0)
      }
      samples.sort((a, b) => a - b)
      return { median: samples[10], max: samples[19], target: target?.className ?? '' }
    })
    console.info(`${kb} KB  mode=${mode}  open=${openMs}ms  typing median=${latency.median.toFixed(1)}ms max=${latency.max.toFixed(1)}ms`)
  } catch (e) {
    console.info(`${kb} KB  failed: ${e}`)
  } finally {
    await browser?.close().catch(() => {})
    child.kill()
    await sleep(800)
  }
}
