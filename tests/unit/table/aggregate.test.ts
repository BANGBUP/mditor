import { describe, expect, it } from 'vitest'
import { aggregateColumn } from '../../../src/table/aggregate'
import { DEFAULT_EFFORT } from '../../../src/table/effort'

const agg = (cells: string[]) => aggregateColumn(cells, DEFAULT_EFFORT)

describe('aggregateColumn — plain numbers', () => {
  it('sums, averages and counts', () => {
    expect(agg(['10', '20', '30'])).toEqual({ effort: false, unit: null, count: 3, sum: 60, avg: 20, excluded: 0 })
  })

  it('ignores empty cells and excludes non-numeric ones', () => {
    expect(agg(['10', '', 'x', '20'])).toEqual({ effort: false, unit: null, count: 2, sum: 30, avg: 15, excluded: 1 })
  })

  it('returns null when there is nothing numeric', () => {
    expect(agg(['abc', 'x'])).toBeNull()
    expect(agg(['', '', ''])).toBeNull()
  })
})

describe('aggregateColumn — effort columns', () => {
  it('converts mixed units to the largest unit present', () => {
    const r = agg(['2 m/d', '3 m/h', '1 m/m'])
    // hours: 16 + 3 + 160 = 179; in months (160h) = 1.11875
    expect(r?.effort).toBe(true)
    expect(r?.unit).toBe('m')
    expect(r?.count).toBe(3)
    expect(r?.sum).toBeCloseTo(1.11875, 5)
    expect(r?.avg).toBeCloseTo(1.11875 / 3, 5)
    expect(r?.excluded).toBe(0)
  })

  it('excludes unitless numbers in an effort column and reports them', () => {
    const r = agg(['5 m/d', '3', '2 m/d'])
    expect(r?.effort).toBe(true)
    expect(r?.unit).toBe('d')
    expect(r?.count).toBe(2)
    expect(r?.sum).toBe(7)
    expect(r?.excluded).toBe(1)
  })

  it('ignores empty cells but counts non-numeric ones as excluded', () => {
    const r = agg(['5 m/d', '', 'abc', '2 m/d'])
    expect(r?.count).toBe(2)
    expect(r?.sum).toBe(7)
    expect(r?.excluded).toBe(1)
  })
})
