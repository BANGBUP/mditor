import { describe, expect, it } from 'vitest'
import { findMatches } from '../../../src/search/find'

describe('findMatches', () => {
  it('finds all non-overlapping matches left to right', () => {
    expect(findMatches('ababab', 'ab', { caseSensitive: true })).toEqual([
      { from: 0, to: 2 },
      { from: 2, to: 4 },
      { from: 4, to: 6 },
    ])
  })

  it('does not overlap matches', () => {
    expect(findMatches('aaaa', 'aa', { caseSensitive: true })).toEqual([
      { from: 0, to: 2 },
      { from: 2, to: 4 },
    ])
  })

  it('ignores case by default and respects the sensitive flag', () => {
    expect(findMatches('Abc abc', 'abc', { caseSensitive: false })).toHaveLength(2)
    expect(findMatches('Abc abc', 'abc', { caseSensitive: true })).toEqual([{ from: 4, to: 7 }])
  })

  it('returns nothing for an empty query or no match', () => {
    expect(findMatches('text', '', { caseSensitive: false })).toEqual([])
    expect(findMatches('text', 'zzz', { caseSensitive: false })).toEqual([])
  })

  it('matches Korean text', () => {
    expect(findMatches('섹션 섹션 끝', '섹션', { caseSensitive: false })).toEqual([
      { from: 0, to: 2 },
      { from: 3, to: 5 },
    ])
  })

  it('honours whole-word boundaries', () => {
    expect(findMatches('cat category cat', 'cat', { caseSensitive: false, wholeWord: true })).toEqual([
      { from: 0, to: 3 },
      { from: 13, to: 16 },
    ])
  })
})
