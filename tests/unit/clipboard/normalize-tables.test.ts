import { describe, expect, it } from 'vitest'
import { normalizeTables } from '../../../src/clipboard/normalize-tables'

/** Parses the normalised HTML and returns each row's cell texts. */
function grid(html: string): string[][] {
  const doc = new DOMParser().parseFromString(html, 'text/html')
  return Array.from(doc.querySelectorAll('tr')).map((tr) =>
    Array.from(tr.querySelectorAll('th,td')).map((c) => c.textContent ?? ''),
  )
}

describe('normalizeTables', () => {
  it('leaves html without a table untouched', () => {
    expect(normalizeTables('<p>그냥 글</p>')).toBe('<p>그냥 글</p>')
  })

  it('keeps a plain rectangular table rectangular', () => {
    const html = '<table><tr><th>a</th><th>b</th></tr><tr><td>1</td><td>2</td></tr></table>'
    const rows = grid(normalizeTables(html))
    expect(rows).toEqual([
      ['a', 'b'],
      ['1', '2'],
    ])
  })

  it('expands a colspan into empty filler cells so rows align', () => {
    const html = '<table><tr><th colspan="2">머리</th></tr><tr><td>1</td><td>2</td></tr></table>'
    const rows = grid(normalizeTables(html))
    expect(rows[0]).toEqual(['머리', ''])
    expect(rows[1]).toEqual(['1', '2'])
  })

  it('expands a rowspan so the column stays aligned on later rows', () => {
    // First column spans two rows; the second row has one real cell that must
    // land in the SECOND column, not the first.
    const html = '<table><tr><td rowspan="2">세로</td><td>x</td></tr><tr><td>y</td></tr></table>'
    const rows = grid(normalizeTables(html))
    expect(rows).toEqual([
      ['세로', 'x'],
      ['', 'y'],
    ])
  })

  it('keeps the lines of multi-paragraph and <br> cells as line breaks', () => {
    const html =
      '<table><tr><td><p>운영</p><p>모니터링</p></td><td>a<br>b</td><td><ul><li>x</li><li>y  z</li></ul><p></p></td></tr></table>'
    const doc = new DOMParser().parseFromString(normalizeTables(html), 'text/html')
    const cells = Array.from(doc.querySelectorAll('th,td')).map((c) => c.innerHTML)
    expect(cells).toEqual(['운영<br>모니터링', 'a<br>b', 'x<br>y z'])
  })

  it('keeps line breaks through the markdown conversion as <br>', async () => {
    const { htmlToMarkdown } = await import('../../../src/clipboard/html-to-markdown')
    const md = htmlToMarkdown('<table><tr><th>a</th><th>b</th></tr><tr><td>x<br>y</td><td><p>p1</p><p>p2</p></td></tr></table>')
    expect(md.split('\n')).toEqual(['| a | b |', '| - | - |', '| x<br>y | p1<br>p2 |'])
  })

  it('bounds a crafted huge colspan/rowspan instead of blowing up', () => {
    const start = Date.now()
    const html = '<table><tr><td colspan="100000" rowspan="100000">x</td></tr></table>'
    const rows = grid(normalizeTables(html))
    expect(Date.now() - start).toBeLessThan(1000)
    expect(rows.length).toBeLessThanOrEqual(10000)
    expect(rows[0].length).toBeLessThanOrEqual(256)
  })

  it('strips scripts and event handlers from pasted table html', () => {
    const html = '<table><tr><td>a<script>alert(1)</script></td></tr></table>'
    const out = normalizeTables(html)
    expect(out).not.toContain('<script')
    expect(out).not.toContain('alert(1)')
  })

  it('pads short rows so every row has the same width', () => {
    const html = '<table><tr><th>a</th><th>b</th><th>c</th></tr><tr><td>1</td></tr></table>'
    const rows = grid(normalizeTables(html))
    expect(rows[0]).toHaveLength(3)
    expect(rows[1]).toHaveLength(3)
    expect(rows[1]).toEqual(['1', '', ''])
  })
})
