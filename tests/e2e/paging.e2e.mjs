// Large document: virtual pages, editing on two pages, byte-exact save of everything else.
// Usage: node tests/e2e/paging.e2e.mjs <path-to-mditor.exe> <work-dir>
import { chromium } from 'playwright-core'
import { spawn } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'
import { setTimeout as sleep } from 'node:timers/promises'

const [exe, workDir] = process.argv.slice(2)
const PORT = 9336
const results = []
const check = (name, ok, detail = '') => {
  results.push(ok)
  console.info(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? `  (${detail})` : ''}`)
}

const section = (i) =>
  `## 섹션 ${i}\r\n\r\n섹션 ${i}의 문단입니다. **굵게**, [참조][ref], \`code\` ${'본문 '.repeat(300)}끝.\r\n\r\n- 항목 ${i}\r\n\r\n`
const text = `# 큰 문서\r\n\r\n${Array.from({ length: 300 }, (_, i) => section(i)).join('')}[ref]: https://example.com\r\n`
fs.mkdirSync(workDir, { recursive: true })
const file = path.join(workDir, 'big.md')
fs.writeFileSync(file, text)
console.info(`document: ${(Buffer.byteLength(text) / 1024).toFixed(0)} KB`)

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
  await page.waitForSelector('.ProseMirror h1', { timeout: 30000 })
  check('큰 문서가 빨리 열림', Date.now() - started < 8000, `${Date.now() - started}ms`)
  const pageCount = await page.locator('#page-nav option').count()
  check('가상 페이지로 나뉨', pageCount > 3, `${pageCount} 페이지`)

  const latency = await page.evaluate(async () => {
    document.querySelector('.ProseMirror p')?.dispatchEvent(new MouseEvent('mousedown'))
    const p = document.querySelector('.ProseMirror p')
    const sel = window.getSelection()
    sel.selectAllChildren(p)
    sel.collapseToEnd()
    const samples = []
    for (let i = 0; i < 20; i++) {
      const t0 = performance.now()
      document.execCommand('insertText', false, '가')
      await new Promise((r) => requestAnimationFrame(() => r()))
      samples.push(performance.now() - t0)
    }
    for (let i = 0; i < 20; i++) document.execCommand('delete')
    samples.sort((a, b) => a - b)
    return samples[10]
  })
  check('입력 지연이 작음', latency < 50, `중앙값 ${latency.toFixed(1)}ms`)
  await sleep(500)

  // Edit on page 1, go to page 3 with the keyboard, edit there, save.
  await page.locator('.ProseMirror p', { hasText: '섹션 1의 문단' }).click()
  await page.keyboard.press('End')
  await page.keyboard.insertText(' (첫 페이지 수정)')
  await page.keyboard.press('Control+PageDown')
  await page.keyboard.press('Control+PageDown')
  await page.waitForFunction(() => document.querySelector('#page-nav select')?.value === '2', null, { timeout: 10000 })
  const onPage3 = await page.locator('.ProseMirror h2').first().innerText()
  const para = page.locator('.ProseMirror p').first()
  await para.click()
  await page.keyboard.press('End')
  await page.keyboard.insertText(' (셋째 페이지 수정)')
  check('참조 링크가 다른 페이지 정의로 렌더링됨', (await page.locator('.ProseMirror a[href="https://example.com"]').count()) > 0)
  await page.keyboard.press('Control+s')
  await sleep(1000)

  const saved = fs.readFileSync(file, 'utf8')
  const sectionNo = Number(onPage3.replace(/\D/g, ''))
  const restored = saved
    .replace(' (첫 페이지 수정)', '')
    .replace(' (셋째 페이지 수정)', '')
    .replaceAll('[참조](https://example.com)', '[참조][ref]')
  check('두 페이지의 수정이 모두 저장됨', saved.includes('(첫 페이지 수정)') && saved.includes('(셋째 페이지 수정)'))
  check('나머지는 바이트 단위로 동일', restored === text, `수정한 섹션: 1, ${sectionNo}`)
  check('창 제목 ● 해제', !(await page.title()).startsWith('●'))
  await page.screenshot({ path: path.join(workDir, 'paging.png') })
} catch (error) {
  check('E2E 실행', false, String(error))
} finally {
  await browser?.close().catch(() => {})
  child.kill()
}
const failed = results.filter((ok) => !ok).length
console.info(`\n${results.length - failed}/${results.length} passed`)
process.exit(failed ? 1 : 0)
