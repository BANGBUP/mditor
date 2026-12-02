// End-to-end check of the real portable exe through WebView2's DevTools protocol.
// Usage: node tests/e2e/app.e2e.mjs <path-to-mditor.exe> <work-dir>
import { chromium } from 'playwright-core'
import { spawn } from 'node:child_process'
import { createHash } from 'node:crypto'
import fs from 'node:fs'
import path from 'node:path'
import { setTimeout as sleep } from 'node:timers/promises'

const [exeSource, workDir] = process.argv.slice(2)
if (!exeSource || !workDir) throw new Error('usage: app.e2e.mjs <exe> <work-dir>')

const PORT = 9333
const PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAABAAAAAQCAIAAACQkWg2AAAAHUlEQVR4nGNk+M9AEmAiTfmohlENoxpGNQwlDQBQqQEfkKMb3QAAAABJRU5ErkJggg==',
  'base64',
)
const results = []
const check = (name, ok, detail = '') => {
  results.push({ name, ok, detail })
  console.info(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? `  (${detail})` : ''}`)
}
const sha = (file) => createHash('sha256').update(fs.readFileSync(file)).digest('hex')

// Portable folder: exe + documents.
fs.rmSync(workDir, { recursive: true, force: true })
const appDir = path.join(workDir, 'portable')
const docDir = path.join(workDir, '문서 폴더')
fs.mkdirSync(appDir, { recursive: true })
fs.mkdirSync(path.join(docDir, 'assets'), { recursive: true })
const exe = path.join(appDir, 'mditor.exe')
fs.copyFileSync(exeSource, exe)
const docPath = path.join(docDir, '샘플.md')
const fixture = fs.readFileSync(new URL('./fixtures/sample.md', import.meta.url), 'utf8').replace(/\r?\n/g, '\r\n')
fs.writeFileSync(docPath, fixture)
fs.writeFileSync(path.join(docDir, 'assets', 'pic.png'), PNG)
const originalHash = sha(docPath)
const localAppData = path.join(process.env.LOCALAPPDATA ?? '', 'app.mditor.editor')
const hadLocalAppData = fs.existsSync(localAppData)

const child = spawn(exe, [docPath], {
  env: { ...process.env, WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS: `--remote-debugging-port=${PORT}` },
  stdio: 'ignore',
})

let browser
let page
try {
  for (let i = 0; i < 40 && !browser; i++) {
    await sleep(500)
    browser = await chromium.connectOverCDP(`http://127.0.0.1:${PORT}`).catch(() => undefined)
  }
  if (!browser) throw new Error('could not connect to WebView2')
  page = browser.contexts()[0].pages()[0]
  page.on('console', (m) => console.info('[console]', m.type(), m.text()))
  page.on('pageerror', (e) => console.info('[pageerror]', e.message))
  await page.waitForSelector('.milkdown .ProseMirror', { timeout: 15000 })
  await sleep(800)
  const shot = (name) => page.screenshot({ path: path.join(workDir, name) })

  // 1. Rendered WYSIWYG, no markdown syntax visible.
  const editorText = await page.locator('.ProseMirror').innerText()
  check('제목이 렌더링됨', (await page.locator('.ProseMirror h1').count()) === 1)
  check('굵게가 렌더링됨', (await page.locator('.ProseMirror strong').first().innerText()) === '렌더링된 상태')
  check('표가 렌더링됨', (await page.locator('.ProseMirror table').count()) >= 1)
  check('마크다운 기호가 보이지 않음', !editorText.includes('__렌더링') && !editorText.includes('===='))
  check('창 제목이 깨끗함', !(await page.title()).startsWith('●'), await page.title())
  await shot('01-opened.png')

  // 2. Security: nothing in the document executed.
  check('XSS 차단 (onerror/script/javascript:)', (await page.evaluate(() => window.__pwned)) === undefined)

  // 3. Local relative image loads through the asset protocol.
  const imgOk = await page
    .locator('.ProseMirror img')
    .first()
    .evaluate((img) => img.complete && img.naturalWidth > 0)
    .catch(() => false)
  check('상대경로 이미지 표시', imgOk)

  // 4. Save without changes keeps bytes identical (CRLF, front matter, reference links...).
  await page.keyboard.press('Control+s')
  await sleep(800)
  check('무변경 저장 시 바이트 동일', sha(docPath) === originalHash)

  // 5. Edit one paragraph; only that block changes on disk.
  await page.locator('.ProseMirror p', { hasText: '마지막 문단.' }).click()
  await page.keyboard.press('End')
  await page.keyboard.insertText(' 추가된 한글 문장')
  await sleep(600)
  check('편집 후 제목에 ● 표시', (await page.title()).startsWith('●'))
  await page.keyboard.press('Control+s')
  await sleep(800)
  const expected = fixture.replace('마지막 문단.', '마지막 문단. 추가된 한글 문장')
  const savedText = fs.readFileSync(docPath, 'utf8')
  check('편집한 문단만 바뀌어 저장됨', savedText === expected, savedText === expected ? '' : JSON.stringify(savedText.slice(-200)))
  check('저장 후 제목 ● 해제', !(await page.title()).startsWith('●'))
  await shot('02-edited.png')

  // 5b. Word-like formatting: new paragraph + Ctrl+B is written as markdown bold.
  await page.keyboard.press('End')
  await page.keyboard.press('Enter')
  await page.keyboard.insertText('굵은 글')
  await page.keyboard.press('Shift+Home')
  await page.keyboard.press('Control+b')
  await page.keyboard.press('Control+s') // immediately: must not lose the debounced change

  await sleep(800)
  const withBold = expected.replace('추가된 한글 문장\r\n', '추가된 한글 문장\r\n\r\n**굵은 글**\r\n')
  const savedBold = fs.readFileSync(docPath, 'utf8')
  check('Ctrl+B 서식이 마크다운으로 저장됨', savedBold === withBold, savedBold === withBold ? '' : JSON.stringify(savedBold.slice(-120)))
  fs.writeFileSync(docPath, expected)
  await sleep(1500)

  // 6. External change is picked up automatically when there are no local edits.
  fs.writeFileSync(docPath, expected.replace('인용문입니다.', '외부에서 바꾼 인용문'))
  await page.waitForFunction(() => document.querySelector('.ProseMirror')?.textContent?.includes('외부에서 바꾼 인용문'), null, { timeout: 8000 }).then(
    () => check('외부 변경 자동 반영', true),
    () => check('외부 변경 자동 반영', false),
  )

  // 6b. Ctrl+C with no selection copies the whole document as HTML with images inlined.
  await page.evaluate(() => {
    window.__copied = null
    navigator.clipboard.write = async (items) => {
      const item = items[0]
      const read = async (type) => {
        try {
          return await (await item.getType(type)).text()
        } catch {
          return null
        }
      }
      window.__copied = { html: await read('text/html'), text: await read('text/plain') }
    }
  })
  await page.locator('.ProseMirror').click()
  await page.keyboard.press('Control+End')
  await page.keyboard.press('Control+c')
  await page.waitForFunction(() => window.__copied !== null, null, { timeout: 5000 }).catch(() => {})
  const copied = await page.evaluate(() => window.__copied)
  check('전체 복사 HTML에 서식 포함', !!copied && copied.html.includes('<strong>') && copied.html.includes('<table'))
  check('전체 복사 시 이미지가 data URI로 인라인', !!copied && copied.html.includes('data:image/png;base64,'))
  check(
    '전체 복사 HTML에 XSS 없음',
    !!copied && !copied.html.includes('onerror') && !copied.html.includes('<script') && !copied.html.toLowerCase().includes('javascript:'),
  )
  check('전체 복사 평문은 마크다운', !!copied && copied.text.includes('마지막 문단.'))

  // 6c. Ctrl+F find/replace in the WYSIWYG view.
  await page.keyboard.press('Control+f')
  await page.waitForSelector('.find-bar.visible', { timeout: 5000 })
  await page.locator('.find-input').first().fill('마지막')
  await page.waitForFunction(() => document.querySelectorAll('.search-match').length > 0, null, { timeout: 5000 }).then(
    () => check('찾기: 일치 항목 강조', true),
    () => check('찾기: 일치 항목 강조', false),
  )
  check('찾기: 개수 표시', (await page.locator('.find-count').innerText()).trim() === '1/1')
  await page.locator('.find-input').nth(1).fill('최종')
  await page.locator('.find-bar .find-btn', { hasText: '모두' }).click()
  await sleep(300)
  await page.keyboard.press('Escape')
  check('찾기 바 닫힘', (await page.locator('.find-bar.visible').count()) === 0)
  await page.keyboard.press('Control+s')
  await sleep(800)
  const replaced = fs.readFileSync(docPath, 'utf8')
  check('바꾸기 결과 저장됨', replaced.includes('최종 문단.') && !replaced.includes('마지막 문단.'), JSON.stringify(replaced.slice(-60)))

  // 7. Source mode shows raw markdown.
  await page.keyboard.press('Control+/')
  await page.waitForSelector('.cm-editor', { timeout: 5000 })
  await sleep(300)
  const raw = await page.locator('.cm-content').innerText()
  check('원문 모드 전환', raw.includes('__렌더링된 상태__') && raw.includes('[ref]: https://example.org'))
  await shot('03-source.png')
  await page.keyboard.press('Control+/')
  await page.waitForSelector('.milkdown .ProseMirror', { timeout: 5000 })

  // 8. Portable: WebView2 data next to the exe, nothing new in %LOCALAPPDATA%.
  check('WebView 데이터가 exe 옆에 생성됨', fs.existsSync(path.join(appDir, 'mditor.data')))
  check('%LOCALAPPDATA%에 흔적 없음', hadLocalAppData || !fs.existsSync(localAppData))
} catch (error) {
  check('E2E 실행', false, String(error))
  await page?.screenshot({ path: path.join(workDir, 'failure.png') }).catch(() => {})
  console.info('[body]', await page?.evaluate(() => document.body.innerText).catch(() => ''))
} finally {
  await browser?.close().catch(() => {})
  child.kill()
}

const failed = results.filter((r) => !r.ok)
console.info(`\n${results.length - failed.length}/${results.length} passed`)
process.exit(failed.length ? 1 : 0)
