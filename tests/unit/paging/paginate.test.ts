import { describe, expect, it } from 'vitest'
import { keepPageEnding, pageAt, pageStart, paginate, referenceDefinitions } from '../../../src/paging/paginate'

const section = (i: number) => `## 섹션 ${i}\n\n${'본문 문장입니다. '.repeat(40)}\n\n- 항목\n- 항목\n\n`
const big = (n: number) => `---\ntitle: x\n---\n\n# 문서\n\n${Array.from({ length: n }, (_, i) => section(i)).join('')}[ref]: https://e.com\n`

describe('paginate', () => {
  it('keeps small documents on one page', () => {
    expect(paginate('# a\n\ntext\n')).toEqual([{ text: '# a\n\ntext\n', title: 'a' }])
  })

  it('splits large documents without changing a character', () => {
    const text = big(60)
    const pages = paginate(text, 5000, 10_000)
    expect(pages.length).toBeGreaterThan(3)
    expect(pages.map((p) => p.text).join('')).toBe(text)
    expect(pages[0].text.startsWith('---\ntitle: x\n---')).toBe(true)
    for (const page of pages.slice(1)) {
      expect(page.text.startsWith('## 섹션')).toBe(true)
      expect(page.title).toMatch(/^섹션 \d+$/)
    }
  })

  it('forces a break when no heading comes', () => {
    const text = Array.from({ length: 400 }, (_, i) => `문단 ${i} ${'x'.repeat(50)}`).join('\n\n') + '\n'
    const pages = paginate(text, 2000, 1000)
    expect(pages.length).toBeGreaterThan(5)
    expect(pages.map((p) => p.text).join('')).toBe(text)
    expect(pages[1].title).toBe('페이지 2')
    expect(Math.max(...pages.map((p) => p.text.length))).toBeLessThan(3200)
  })

  it('collects reference definitions outside code blocks', () => {
    expect(referenceDefinitions(big(1))).toBe('[ref]: https://e.com')
    expect(referenceDefinitions('```\n[x]: not-a-def\n```\n\n[y]: http://y\n')).toBe('[y]: http://y')
  })

  it('never cuts inside fenced code, HTML comments or lists', () => {
    const filler = 'p '.repeat(400)
    const hidden = Array.from({ length: 30 }, (_, i) => `\n## 코드 속 제목 ${i}\n\n${filler}\n`).join('')
    const text = [
      `# 시작\n\n${filler}\n\n`,
      '```md\n', hidden, '```\n\n',
      '<!--\n', hidden, '-->\n\n',
      '- item\n\n  continued paragraph\n\n',
      `## 진짜 제목\n\n${filler}\n`,
    ].join('')
    const pages = paginate(text, 2000, 1000)
    expect(pages.map((p) => p.text).join('')).toBe(text)
    for (const page of pages.slice(1)) {
      expect(page.text.startsWith('## 진짜 제목')).toBe(true)
    }
  })

  it('handles nested and longer fences', () => {
    const filler = 'q '.repeat(800)
    const text = `# a\n\n${filler}\n\n~~~~\n\`\`\`\n\n# inside\n\n${filler}\n~~~~\n\n# after\n\n${filler}\n`
    const titles = paginate(text, 1000, 100).map((p) => p.title)
    expect(titles).toEqual(['a', 'after'])
  })

  it('finds pages by offset', () => {
    const pages = [{ text: 'aaa', title: '' }, { text: 'bb', title: '' }]
    expect(pageAt(pages, 0)).toBe(0)
    expect(pageAt(pages, 3)).toBe(1)
    expect(pageAt(pages, 99)).toBe(1)
    expect(pageStart(pages, 1)).toBe(3)
  })

  it('keeps the blank line between pages after an edit', () => {
    expect(keepPageEnding('para edited\n', 'para\n\n')).toBe('para edited\n\n')
    expect(keepPageEnding('same\n\n', 'same\n\n')).toBe('same\n\n')
    expect(keepPageEnding('', 'x\n\n')).toBe('')
  })
})
