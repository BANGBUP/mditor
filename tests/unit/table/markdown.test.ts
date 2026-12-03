import { describe, expect, it } from 'vitest'
import { rowToMarkdown, tableAround } from '../../../src/table/markdown'

const doc = [
  '# 제목',
  '',
  '| 항목 | 공수 | 비고 |',
  '| --- | --- | --- |',
  '| 설계 | 2 m/d | |',
  '| 구현 | 3 m/d | 진행 |',
  '',
  '끝',
]

describe('tableAround', () => {
  it('finds the table block around a cursor line and parses the grid', () => {
    const table = tableAround(doc, 4)
    expect(table?.start).toBe(2)
    expect(table?.end).toBe(5)
    expect(table?.grid).toEqual([
      ['항목', '공수', '비고'],
      ['설계', '2 m/d', ''],
      ['구현', '3 m/d', '진행'],
    ])
  })

  it('returns null when the cursor is not in a table', () => {
    expect(tableAround(doc, 0)).toBeNull()
    expect(tableAround(doc, 7)).toBeNull()
  })

  it('needs a header and a separator row', () => {
    expect(tableAround(['| a | b |', 'plain'], 0)).toBeNull()
  })
})

describe('tableAround — escaped pipes', () => {
  it('keeps an escaped pipe inside a cell instead of splitting on it', () => {
    const lines = ['| a | b |', '| --- | --- |', String.raw`| x \| y | 1 |`]
    const table = tableAround(lines, 2)
    expect(table?.grid[1]).toEqual(['x | y', '1'])
  })
})

describe('rowToMarkdown', () => {
  it('wraps cells in pipes', () => {
    expect(rowToMarkdown(['합계', '5 m/d', ''])).toBe('| 합계 | 5 m/d |  |')
    expect(rowToMarkdown(['평균', 'a|b'])).toBe('| 평균 | a\\|b |')
  })
})
