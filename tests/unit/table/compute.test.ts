import { describe, expect, it } from 'vitest'
import {
  columnSummary,
  isSummaryRow,
  placementStart,
  planBelow,
  rangeSummary,
  summaryKindOf,
  summaryUpdate,
  trailingOwnCount,
  type KindValues,
} from '../../../src/table/compute'
import { DEFAULT_EFFORT } from '../../../src/table/effort'

const grid = [
  ['항목', '공수', '비고'],
  ['설계', '2 m/d', ''],
  ['구현', '3 m/d', '진행'],
]

describe('isSummaryRow', () => {
  it('recognises total rows by their first filled cell', () => {
    expect(isSummaryRow(['합계', '5M/D'])).toBe(true)
    expect(isSummaryRow(['', '총 M/D', '12M/D'])).toBe(true)
    expect(isSummaryRow(['소계', '1'])).toBe(true)
    expect(isSummaryRow(['Total', '3'])).toBe(true)
    expect(isSummaryRow(['총M/D', '3'])).toBe(true)
  })

  it('needs a word boundary after English labels', () => {
    expect(isSummaryRow(['Summit', '3'])).toBe(false)
    expect(isSummaryRow(['Counter', '3'])).toBe(false)
    expect(isSummaryRow(['Totally', '3'])).toBe(false)
    expect(isSummaryRow(['Total M/D', '3'])).toBe(true)
    expect(isSummaryRow(['Sum:', '3'])).toBe(true)
    expect(isSummaryRow(['Summer', '3'])).toBe(false)
    expect(isSummaryRow(['Average Joe', '3'])).toBe(false)
    expect(isSummaryRow(['Count Basie', '3'])).toBe(false)
    expect(isSummaryRow(['Total (M/D)', '3'])).toBe(true)
  })

  it('matches labels in linear time on hostile cells', () => {
    const start = Date.now()
    expect(isSummaryRow([`총${'/'.repeat(100000)}한`])).toBe(false)
    expect(isSummaryRow([`total${' :'.repeat(50000)}x`])).toBe(false)
    expect(isSummaryRow([`sum${'m'.repeat(100000)}1`])).toBe(false)
    expect(Date.now() - start).toBeLessThan(1000)
  })

  it('keeps a data row named like a word that starts with a label in the sum', () => {
    const g = [
      ['계절', '값'],
      ['Spring', '10'],
      ['Summer', '20'],
      ['Autumn', '30'],
    ]
    expect(rangeSummary(g, [1], 1, 4, DEFAULT_EFFORT, ['sum'])?.values[0].cells.get(1)).toBe('60')
  })

  it('does not treat names that merely start like a label as totals', () => {
    expect(isSummaryRow(['총무팀', '3'])).toBe(false)
    expect(isSummaryRow(['설계', '2'])).toBe(false)
    expect(isSummaryRow(['', '', ''])).toBe(false)
  })
})

describe('summaryKindOf', () => {
  it('reads the kind from the row label', () => {
    expect(summaryKindOf(['총 M/D', '5'])).toBe('sum')
    expect(summaryKindOf(['합계', '5'])).toBe('sum')
    expect(summaryKindOf(['평균', '2'])).toBe('avg')
    expect(summaryKindOf(['Count', '2'])).toBe('count')
    expect(summaryKindOf(['설계', '2'])).toBeNull()
  })
})

describe('rangeSummary', () => {
  it('aggregates the chosen columns over a row range', () => {
    const out = rangeSummary(grid, [1], 1, 3, DEFAULT_EFFORT, ['sum', 'avg'])
    expect(out?.values).toEqual([
      { kind: 'sum', cells: new Map([[1, '5M/D']]) },
      { kind: 'avg', cells: new Map([[1, '2.5M/D']]) },
    ])
  })

  it('skips the document own total row so it is not counted twice', () => {
    const g = [
      ['과제', '운영'],
      ['a', '2.5MD'],
      ['b', '1.5M/D'],
      ['총 M/D', '12M/D'],
    ]
    const out = rangeSummary(g, [1], 1, g.length, DEFAULT_EFFORT, ['sum'])
    expect(out?.values[0].cells.get(1)).toBe('4M/D')
  })

  it('returns null when no chosen column has a number', () => {
    expect(rangeSummary(grid, [0, 2], 1, 3, DEFAULT_EFFORT, ['sum'])).toBeNull()
  })
})

describe('planBelow', () => {
  const sum: KindValues = { kind: 'sum', cells: new Map([[1, '5M/D']]) }
  const avg: KindValues = { kind: 'avg', cells: new Map([[1, '2.5M/D']]) }

  it('appends a labelled row when the selection ends the table', () => {
    expect(planBelow(grid, 3, [sum])).toEqual([{ type: 'insert', row: 3, cells: ['합계', '5M/D', ''] }])
  })

  it('fills an existing total row without touching its label', () => {
    const g = [...grid, ['총 M/D', '99M/D', '']]
    expect(planBelow(g, 3, [sum])).toEqual([{ type: 'fill', row: 3, cells: new Map([[1, '5M/D']]) }])
  })

  it('fills a blank row and labels it', () => {
    const g = [...grid, ['', '', '']]
    expect(planBelow(g, 3, [sum])).toEqual([
      {
        type: 'fill',
        row: 3,
        cells: new Map([
          [1, '5M/D'],
          [0, '합계'],
        ]),
      },
    ])
  })

  it('inserts instead of overwriting a data row below the selection', () => {
    expect(planBelow(grid, 2, [sum])).toEqual([{ type: 'insert', row: 2, cells: ['합계', '5M/D', ''] }])
  })

  it('stacks several kinds downward', () => {
    expect(planBelow(grid, 3, [sum, avg])).toEqual([
      { type: 'insert', row: 3, cells: ['합계', '5M/D', ''] },
      { type: 'insert', row: 4, cells: ['평균', '2.5M/D', ''] },
    ])
  })

  it('steps over a total row of another kind instead of overwriting it', () => {
    const g = [...grid, ['총 M/D', '5M/D', '']]
    expect(planBelow(g, 3, [avg])).toEqual([{ type: 'insert', row: 4, cells: ['평균', '2.5M/D', ''] }])
  })

  it('updates its own stacked rows on a re-run (no duplicates)', () => {
    const g = [...grid, ['합계', '1M/D', ''], ['평균', '1M/D', '']]
    expect(planBelow(g, 3, [sum, avg])).toEqual([
      { type: 'fill', row: 3, cells: new Map([[1, '5M/D']]) },
      { type: 'fill', row: 4, cells: new Map([[1, '2.5M/D']]) },
    ])
  })

  it('never writes a value over the label column', () => {
    const g = [
      ['No', '공수'],
      ['1', '1'],
      ['2', '2'],
      ['합계', '1'],
    ]
    const both: KindValues = {
      kind: 'sum',
      cells: new Map([
        [0, '3'],
        [1, '3'],
      ]),
    }
    expect(planBelow(g, 3, [both])).toEqual([{ type: 'fill', row: 3, cells: new Map([[1, '3']]) }])
    expect(planBelow(g.slice(0, 3), 3, [both])).toEqual([{ type: 'insert', row: 3, cells: ['합계', '3'] }])
  })

  it('finds its own rows even when they are in another order', () => {
    const g = [...grid, ['평균', '1M/D', ''], ['합계', '1M/D', '']]
    expect(planBelow(g, 3, [sum, avg])).toEqual([
      { type: 'fill', row: 4, cells: new Map([[1, '5M/D']]) },
      { type: 'fill', row: 3, cells: new Map([[1, '2.5M/D']]) },
    ])
  })

  it('never writes into a name-only data row', () => {
    const g = [...grid, ['AI 서치', '', '']]
    expect(planBelow(g, 3, [sum])).toEqual([{ type: 'insert', row: 3, cells: ['합계', '5M/D', ''] }])
  })

  it('fills the explicitly chosen cell first even in a data row', () => {
    const g = [
      ['항목', '공수'],
      ['설계', '2 m/d'],
      ['구현', ''],
    ]
    expect(planBelow(g, 2, [sum], true)).toEqual([{ type: 'fill', row: 2, cells: new Map([[1, '5M/D']]) }])
  })
})

describe('placementStart', () => {
  it('pulls back over summary rows at the bottom of the selection', () => {
    const g = [...grid, ['합계', '9M/D', '']]
    // rows 1..3 selected (bottom exclusive = 4) and row 3 is the total row
    expect(placementStart(g, 1, 4)).toBe(3)
  })

  it('keeps the row after the selection otherwise', () => {
    expect(placementStart(grid, 1, 3)).toBe(3)
  })
})

describe('summaryUpdate', () => {
  it('builds the requested rows below the table', () => {
    const out = summaryUpdate(grid, DEFAULT_EFFORT, ['sum'])
    expect(out?.rows).toEqual([['합계', '5M/D', '']])
    expect(out?.replace).toBe(0)
  })

  it('updates its own rows in place and keeps kinds not requested', () => {
    const g = [
      ['항목', '공수'],
      ['a', '2 m/d'],
      ['b', '3 m/d'],
      ['합계', '1M/D'],
      ['개수', '2'],
    ]
    expect(trailingOwnCount(g)).toBe(2)
    const out = summaryUpdate(g, DEFAULT_EFFORT, ['sum', 'avg'])
    expect(out?.replace).toBe(2)
    expect(out?.rows).toEqual([
      ['합계', '5M/D'],
      ['개수', '2'],
      ['평균', '2.5M/D'],
    ])
  })

  it('returns null when no column has numbers', () => {
    const g = [
      ['a', 'b'],
      ['x', 'y'],
    ]
    expect(summaryUpdate(g, DEFAULT_EFFORT, ['sum'])).toBeNull()
  })
})

describe('columnSummary', () => {
  it('formats sum, avg and count for one column', () => {
    expect(columnSummary(grid, 1, DEFAULT_EFFORT)).toEqual({
      header: '공수',
      sum: '5M/D',
      avg: '2.5M/D',
      count: '2',
      excluded: 0,
    })
  })

  it('returns null for a non-numeric column', () => {
    expect(columnSummary(grid, 0, DEFAULT_EFFORT)).toBeNull()
  })
})

describe('trailingOwnCount in the Korean UI', () => {
  it('leaves a hand-written English "Count" row alone', () => {
    const g = [
      ['항목', '값'],
      ['a', '1'],
      ['Count', '12'],
    ]
    expect(trailingOwnCount(g)).toBe(0)
  })
})
