import { describe, expect, it } from 'vitest'
import { htmlToMarkdown, looksStructured } from '../../../src/clipboard/html-to-markdown'

describe('htmlToMarkdown', () => {
  it('converts headings and inline formatting', () => {
    expect(htmlToMarkdown('<h1>제목</h1><p>본문 <strong>굵게</strong> <em>기울임</em></p>')).toBe(
      '# 제목\n\n본문 **굵게** *기울임*',
    )
  })

  it('converts unordered lists', () => {
    expect(htmlToMarkdown('<ul><li>하나</li><li>둘</li></ul>')).toBe('- 하나\n- 둘')
  })

  it('converts a table to GFM', () => {
    const html = '<table><thead><tr><th>항목</th><th>값</th></tr></thead><tbody><tr><td>a</td><td>1</td></tr></tbody></table>'
    expect(htmlToMarkdown(html)).toContain('| 항목 | 값 |')
    expect(htmlToMarkdown(html)).toContain('| a | 1 |')
  })

  it('converts links', () => {
    expect(htmlToMarkdown('<p><a href="https://x.test">링크</a></p>')).toBe('[링크](https://x.test)')
  })

  it('returns empty string for empty or whitespace-only html', () => {
    expect(htmlToMarkdown('')).toBe('')
    expect(htmlToMarkdown('   ')).toBe('')
  })

  it('strips scripts and unknown wrappers but keeps their text', () => {
    expect(htmlToMarkdown('<div><script>alert(1)</script><p>안전</p></div>')).toBe('안전')
  })
})

describe('looksStructured', () => {
  it('detects block structure worth converting', () => {
    expect(looksStructured('<table><tr><td>1</td></tr></table>')).toBe(true)
    expect(looksStructured('<ul><li>a</li></ul>')).toBe(true)
    expect(looksStructured('<h2>제목</h2>')).toBe(true)
  })

  it('leaves plain or inline-only html alone', () => {
    expect(looksStructured('<span>그냥 텍스트</span>')).toBe(false)
    expect(looksStructured('plain text')).toBe(false)
  })
})
