import { describe, expect, it } from 'vitest'
import { DEFAULT_EFFORT, dominantUnit, parseCell, toHours, fromHours, largestUnit } from '../../../src/table/effort'

describe('parseCell', () => {
  it('reads a plain number', () => {
    expect(parseCell('3')).toEqual({ value: 3, unit: null })
  })

  it('reads decimals and thousands separators', () => {
    expect(parseCell('1,200')).toEqual({ value: 1200, unit: null })
    expect(parseCell('3.0')).toEqual({ value: 3, unit: null })
  })

  it('reads effort units m/h, m/d, m/m (case/space tolerant)', () => {
    expect(parseCell('2 m/d')).toEqual({ value: 2, unit: 'd' })
    expect(parseCell('0.5m/m')).toEqual({ value: 0.5, unit: 'm' })
    expect(parseCell('10 M/H')).toEqual({ value: 10, unit: 'h' })
    expect(parseCell('1,200 m/h')).toEqual({ value: 1200, unit: 'h' })
  })

  it('reads unit typos: slash dropped (MD) or misplaced (/MD)', () => {
    expect(parseCell('2.5MD')).toEqual({ value: 2.5, unit: 'd' })
    expect(parseCell('1/MD')).toEqual({ value: 1, unit: 'd' })
    expect(parseCell('5 /MD')).toEqual({ value: 5, unit: 'd' })
    expect(parseCell('8mh')).toEqual({ value: 8, unit: 'h' })
    expect(parseCell('1/MM')).toEqual({ value: 1, unit: 'm' })
    expect(parseCell('1.5M/D')).toEqual({ value: 1.5, unit: 'd' })
  })

  it('does not read millimetres (mm without a slash) as man-months', () => {
    expect(parseCell('10 mm')).toBeNull()
    expect(parseCell('5mm')).toBeNull()
    expect(parseCell('1 M/M')).toEqual({ value: 1, unit: 'm' })
  })

  it('does not read a bare trailing m or a name as a unit', () => {
    expect(parseCell('3m')).toBeNull()
    expect(parseCell('3dm')).toBeNull()
  })

  it('allows a leading minus', () => {
    expect(parseCell('-2 m/d')).toEqual({ value: -2, unit: 'd' })
  })

  it('rejects non-numeric or unknown-unit cells', () => {
    expect(parseCell('')).toBeNull()
    expect(parseCell('abc')).toBeNull()
    expect(parseCell('약 3')).toBeNull()
    expect(parseCell('3시간')).toBeNull()
    expect(parseCell('3 m/x')).toBeNull()
  })

  it('handles hostile long input quickly and safely (no ReDoS)', () => {
    const start = Date.now()
    expect(parseCell(`${'9'.repeat(100000)}x`)).toBeNull()
    expect(parseCell(`5${' '.repeat(100000)}x`)).toBeNull()
    expect(parseCell(`5${' / '.repeat(30000)}m`)).toBeNull()
    expect(parseCell(`5 m${' '.repeat(100000)}/x`)).toBeNull()
    expect(Date.now() - start).toBeLessThan(1000)
    // A long valid number still parses.
    expect(parseCell('9'.repeat(30))?.unit).toBeNull()
  })
})

describe('toHours / fromHours', () => {
  it('converts by the config (default 8h/day, 20d/month)', () => {
    expect(toHours({ value: 2, unit: 'd' }, DEFAULT_EFFORT)).toBe(16)
    expect(toHours({ value: 0.5, unit: 'm' }, DEFAULT_EFFORT)).toBe(80)
    expect(toHours({ value: 3, unit: 'h' }, DEFAULT_EFFORT)).toBe(3)
  })

  it('round-trips through hours', () => {
    expect(fromHours(160, 'm', DEFAULT_EFFORT)).toBe(1)
    expect(fromHours(16, 'd', DEFAULT_EFFORT)).toBe(2)
    expect(fromHours(5, 'h', DEFAULT_EFFORT)).toBe(5)
  })

  it('honours a custom config', () => {
    const cfg = { hoursPerDay: 8, daysPerMonth: 22 }
    expect(toHours({ value: 1, unit: 'm' }, cfg)).toBe(176)
  })
})

describe('largestUnit', () => {
  it('orders h < d < m', () => {
    expect(largestUnit(['h', 'd'])).toBe('d')
    expect(largestUnit(['h', 'm', 'd'])).toBe('m')
    expect(largestUnit(['h'])).toBe('h')
  })
})

describe('dominantUnit', () => {
  it('picks the most frequent unit', () => {
    expect(dominantUnit(['d', 'd', 'm'])).toBe('d')
    expect(dominantUnit(['h', 'h', 'h', 'd'])).toBe('h')
  })

  it('breaks a tie toward the coarser unit', () => {
    expect(dominantUnit(['h', 'd'])).toBe('d')
    expect(dominantUnit(['m', 'd'])).toBe('m')
  })
})
