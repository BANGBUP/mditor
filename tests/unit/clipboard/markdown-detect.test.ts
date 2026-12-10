import { describe, expect, it } from 'vitest'
import { looksLikeMarkdown, markdownPasteSource } from '../../../src/clipboard/markdown-detect'

describe('looksLikeMarkdown', () => {
  it('spots block markdown: headings, fences, tables', () => {
    expect(looksLikeMarkdown('### 다듬은 내용\n\n본문')).toBe(true)
    expect(looksLikeMarkdown('```ts\nconst a = 1\n```')).toBe(true)
    expect(looksLikeMarkdown('| a | b |\n| --- | --- |\n| 1 | 2 |')).toBe(true)
  })

  it('needs two weaker signals (lists, bold, links, quotes, inline code)', () => {
    expect(looksLikeMarkdown('- 항목 하나\n- 항목 둘\n\n**굵게**')).toBe(true)
    expect(looksLikeMarkdown('> 인용\n\n[링크](https://example.com)')).toBe(true)
    expect(looksLikeMarkdown('1. 첫째\n2. 둘째\n\n`code`')).toBe(true)
  })

  it('leaves ordinary text alone', () => {
    expect(looksLikeMarkdown('그냥 문장입니다. 회의는 3시 - 4시.')).toBe(false)
    expect(looksLikeMarkdown('- 하나만 있는 대시 줄')).toBe(false)
    expect(looksLikeMarkdown('#해시태그 아님')).toBe(false)
    expect(looksLikeMarkdown('')).toBe(false)
  })

  it('stays fast on a huge or hostile paste', () => {
    const start = Date.now()
    looksLikeMarkdown(`${'*'.repeat(200000)}\n${'['.repeat(100000)}](`)
    looksLikeMarkdown('a\n'.repeat(500000))
    expect(Date.now() - start).toBeLessThan(1000)
  })
})

describe('markdownPasteSource', () => {
  const md = '# 제목\n\n- a\n- b'

  it('takes markdown copied from a VS Code markdown editor even with its HTML', () => {
    expect(markdownPasteSource({ text: md, html: '<div>colored</div>', vscode: '{"mode":"markdown"}' })).toBe(md)
  })

  it('takes plain-text markdown (no HTML)', () => {
    expect(markdownPasteSource({ text: md, html: '', vscode: '' })).toBe(md)
  })

  it('leaves code from VS Code, rich HTML pastes and plain prose to the default paste', () => {
    expect(markdownPasteSource({ text: 'x = 1', html: '<div/>', vscode: '{"mode":"python"}' })).toBeNull()
    expect(markdownPasteSource({ text: md, html: '<h1>제목</h1>', vscode: '' })).toBeNull()
    expect(markdownPasteSource({ text: '그냥 문장', html: '', vscode: '' })).toBeNull()
    expect(markdownPasteSource({ text: md, html: '', vscode: 'not json' })).toBe(md)
  })

  it('normalises Windows line ends', () => {
    expect(markdownPasteSource({ text: '# a\r\n\r\n- b\r\n', html: '', vscode: '' })).toBe('# a\n\n- b\n')
  })
})
