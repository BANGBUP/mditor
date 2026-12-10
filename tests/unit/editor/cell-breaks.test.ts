import { describe, expect, it } from 'vitest'
import { unified } from 'unified'
import remarkParse from 'remark-parse'
import remarkGfm from 'remark-gfm'
import remarkStringify from 'remark-stringify'
import type { Root } from 'mdast'
import { breakHandler, cellBrToBreak } from '../../../src/editor/table/cell-breaks'

const parse = (md: string): Root => {
  const processor = unified().use(remarkParse).use(remarkGfm).use(cellBrToBreak)
  return processor.runSync(processor.parse(md)) as Root
}
const stringify = (tree: Root): string =>
  unified().use(remarkGfm).use(remarkStringify, { handlers: { break: breakHandler } }).stringify(tree)

const table = (cells: string) => `| a | b |\n| --- | --- |\n| ${cells} |\n`

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const firstBodyCell = (tree: Root, col = 0): any => (tree.children[0] as any).children[1].children[col]

describe('cellBrToBreak', () => {
  it('turns <br> variants inside a table cell into line breaks', () => {
    const tree = parse(table('x<br>y | 1<br/>2<BR />3'))
    expect(firstBodyCell(tree).children.map((n: { type: string }) => n.type)).toEqual(['text', 'break', 'text'])
    expect(firstBodyCell(tree, 1).children.map((n: { type: string }) => n.type)).toEqual([
      'text',
      'break',
      'text',
      'break',
      'text',
    ])
  })

  it('finds <br> nested in emphasis inside a cell', () => {
    const tree = parse(table('**x<br>y** | 1'))
    const strong = firstBodyCell(tree).children[0]
    expect(strong.type).toBe('strong')
    expect(strong.children.map((n: { type: string }) => n.type)).toEqual(['text', 'break', 'text'])
  })

  it('leaves other HTML and <br> outside tables alone', () => {
    const tree = parse('text<br>more\n\n' + table('<span>x</span> | 1'))
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    expect((tree.children[0] as any).children[1]).toMatchObject({ type: 'html', value: '<br>' })
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const cell = (tree.children[1] as any).children[1].children[0]
    expect(cell.children[0]).toMatchObject({ type: 'html', value: '<span>' })
  })
})

describe('breakHandler', () => {
  it('writes a line break in a table cell as <br> so the row stays on one line', () => {
    const md = stringify(parse(table('x<br>y | 1<br/>2')))
    expect(md).toContain('| x<br>y')
    expect(md).toContain('1<br>2')
    expect(md.trim().split('\n')).toHaveLength(3)
  })

  it('round-trips a cell with line breaks', () => {
    const once = stringify(parse(table('x<br>y | 1')))
    expect(stringify(parse(once))).toBe(once)
  })

  it('keeps the normal hard break outside tables', () => {
    const tree: Root = {
      type: 'root',
      children: [{ type: 'paragraph', children: [{ type: 'text', value: 'a' }, { type: 'break' }, { type: 'text', value: 'b' }] }],
    }
    expect(stringify(tree)).toBe('a\\\nb\n')
  })
})

describe('trailing line breaks in a cell', () => {
  it('are dropped so repeated saves give the same text', () => {
    const tree: Root = parse(table('a | 1'))
    const cell = firstBodyCell(tree)
    cell.children = [{ type: 'text', value: 'a' }, { type: 'break' }, { type: 'break' }]
    const once = stringify(tree)
    expect(once).toContain('| a ')
    expect(once).not.toContain('<br>')
    expect(stringify(parse(once))).toBe(once)
  })

  it('keeps breaks that have text after them', () => {
    const md = stringify(parse(table('<br>x<br><br>y | 1')))
    expect(md).toContain('<br>x<br><br>y')
  })

  it('drops trailing <br> when reading a cell', () => {
    const tree = parse(table('a<br><br> | 1'))
    expect(firstBodyCell(tree).children.map((n: { type: string }) => n.type)).toEqual(['text'])
  })
})
