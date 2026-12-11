import { describe, expect, it } from 'vitest'
import { SYMBOL_GROUPS, symbolGroupName } from '../../../src/ui/symbols'

describe('SYMBOL_GROUPS', () => {
  it('has named, non-empty groups', () => {
    expect(SYMBOL_GROUPS.length).toBeGreaterThan(3)
    for (const group of SYMBOL_GROUPS) {
      expect(symbolGroupName(group.id)).toBeTruthy()
      expect(group.chars.length).toBeGreaterThan(0)
    }
  })

  it('contains the commonly asked-for symbols', () => {
    const all = SYMBOL_GROUPS.flatMap((g) => g.chars)
    for (const char of ['☐', '☑', '✓', '→', '─', '├', '└', '▶']) {
      expect(all).toContain(char)
    }
  })

  it('has no duplicate characters', () => {
    const all = SYMBOL_GROUPS.flatMap((g) => g.chars)
    expect(new Set(all).size).toBe(all.length)
  })
})
