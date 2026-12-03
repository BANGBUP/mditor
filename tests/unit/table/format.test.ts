import { describe, expect, it } from 'vitest'
import { formatNumber, formatValue } from '../../../src/table/format'

describe('formatNumber', () => {
  it('adds thousands separators', () => {
    expect(formatNumber(1200)).toBe('1,200')
    expect(formatNumber(1234567)).toBe('1,234,567')
  })

  it('keeps integers clean and trims trailing zeros', () => {
    expect(formatNumber(7)).toBe('7')
    expect(formatNumber(3.5)).toBe('3.5')
    expect(formatNumber(3.0)).toBe('3')
  })

  it('rounds to two decimals', () => {
    expect(formatNumber(1.11875)).toBe('1.12')
    expect(formatNumber(0.5)).toBe('0.5')
  })

  it('handles negatives and decimals together', () => {
    expect(formatNumber(-1234.5)).toBe('-1,234.5')
  })

  it('does not crash on non-finite or overflow values', () => {
    expect(formatNumber(Infinity)).toBe('—')
    expect(formatNumber(-Infinity)).toBe('—')
    expect(formatNumber(NaN)).toBe('—')
    expect(() => formatNumber(1e22)).not.toThrow()
  })
})

describe('formatValue', () => {
  it('appends the effort unit', () => {
    expect(formatValue(7, 'd')).toBe('7 m/d')
    expect(formatValue(1.12, 'm')).toBe('1.12 m/m')
  })

  it('leaves plain numbers unadorned', () => {
    expect(formatValue(60, null)).toBe('60')
  })
})
