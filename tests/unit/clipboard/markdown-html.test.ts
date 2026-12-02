import { describe, expect, it } from 'vitest'
import { markdownToHtml } from '../../../src/clipboard/markdown-html'

describe('markdownToHtml', () => {
  it('renders inline and block markdown', () => {
    expect(markdownToHtml('**굵게**')).toContain('<strong>굵게</strong>')
    expect(markdownToHtml('# 제목')).toContain('<h1>제목</h1>')
  })

  it('renders GFM tables', () => {
    const html = markdownToHtml('| a | b |\n|---|---|\n| 1 | 2 |\n')
    expect(html).toContain('<table>')
    expect(html).toContain('<td>1</td>')
  })

  it('keeps image elements for later inlining', () => {
    expect(markdownToHtml('![설명](assets/pic.png)')).toContain('src="assets/pic.png"')
  })

  it('strips scripts and dangerous handlers', () => {
    const html = markdownToHtml('<script>window.__pwned=1</script>\n\ntext')
    expect(html).not.toContain('<script')
    expect(html).not.toContain('__pwned')
  })

  it('drops javascript: links', () => {
    const html = markdownToHtml('[click](javascript:alert(1))')
    expect(html).not.toContain('javascript:')
  })

  it('returns an empty string for empty input', () => {
    expect(markdownToHtml('').trim()).toBe('')
  })
})
