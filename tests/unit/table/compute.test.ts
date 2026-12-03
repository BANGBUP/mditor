import { describe, expect, it } from 'vitest'
import { cellSum, columnSummary, summaryRows, trailingSummaryCount } from '../../../src/table/compute'
import { DEFAULT_EFFORT } from '../../../src/table/effort'

const grid = [
  ['항목', '공수', '비고'],
  ['설계', '2 m/d', ''],
  ['구현', '3 m/d', '진행'],
]

describe('summaryRows', () => {
  it('builds 합계·평균·개수 rows with labels and per-column values', () => {
    const out = summaryRows(grid, DEFAULT_EFFORT, ['sum', 'avg', 'count'])
    expect(out?.rows).toEqual([
      ['합계', '5 m/d', ''],
      ['평균', '2.5 m/d', ''],
      ['개수', '2', ''],
    ])
    expect(out?.usedColumns).toEqual([1])
    expect(out?.excluded).toBe(0)
  })

  it('reports excluded unitless cells', () => {
    const g = [
      ['항목', '공수'],
      ['a', '2 m/d'],
      ['b', '3'],
    ]
    const out = summaryRows(g, DEFAULT_EFFORT, ['sum'])
    expect(out?.rows).toEqual([['합계', '2 m/d']])
    expect(out?.excluded).toBe(1)
  })

  it('returns null when no column has numbers', () => {
    const g = [
      ['a', 'b'],
      ['x', 'y'],
    ]
    expect(summaryRows(g, DEFAULT_EFFORT, ['sum'])).toBeNull()
  })

  it('ignores existing summary rows so a re-run is idempotent', () => {
    const g = [
      ['항목', '공수'],
      ['a', '2 m/d'],
      ['b', '3 m/d'],
      ['합계', '5 m/d'],
      ['평균', '2.5 m/d'],
      ['개수', '2'],
    ]
    expect(trailingSummaryCount(g)).toBe(3)
    const out = summaryRows(g, DEFAULT_EFFORT, ['sum', 'avg', 'count'])
    expect(out?.rows).toEqual([
      ['합계', '5 m/d'],
      ['평균', '2.5 m/d'],
      ['개수', '2'],
    ])
  })
})

describe('columnSummary', () => {
  it('formats sum, avg and count for one column', () => {
    expect(columnSummary(grid, 1, DEFAULT_EFFORT)).toEqual({
      header: '공수',
      sum: '5 m/d',
      avg: '2.5 m/d',
      count: '2',
      excluded: 0,
    })
  })

  it('returns null for a non-numeric column', () => {
    expect(columnSummary(grid, 0, DEFAULT_EFFORT)).toBeNull()
  })
})

describe('cellSum', () => {
  it('sums a column, excluding the header and the target cell', () => {
    const g = [
      ['항목', '공수'],
      ['설계', '2 m/d'],
      ['구현', '3 m/d'],
      ['합계', ''],
    ]
    const out = cellSum(g, 1, 3, DEFAULT_EFFORT)
    expect(out?.text).toBe('5 m/d')
    expect(out?.excluded).toBe(0)
  })

  it('returns null when the column has nothing to sum', () => {
    const g = [
      ['항목', '비고'],
      ['설계', '메모'],
      ['구현', ''],
    ]
    expect(cellSum(g, 1, 2, DEFAULT_EFFORT)).toBeNull()
  })
})
