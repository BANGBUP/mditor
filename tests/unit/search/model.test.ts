import { describe, expect, it } from 'vitest'
import {
  applyReplaceAll,
  emptyFind,
  nextIndex,
  prevIndex,
  withCaseSensitive,
  withCurrent,
  withQuery,
  withReplace,
} from '../../../src/search/model'

describe('find model', () => {
  it('starts empty', () => {
    const s = emptyFind()
    expect(s.matches).toEqual([])
    expect(s.current).toBe(-1)
  })

  it('withQuery computes matches and returns a new object', () => {
    const s = emptyFind()
    const next = withQuery(s, 'ab', 'abab')
    expect(next.matches).toHaveLength(2)
    expect(next.current).toBe(0)
    expect(s.matches).toEqual([]) // input unchanged
  })

  it('withQuery resets current to -1 when nothing matches', () => {
    expect(withQuery(emptyFind(), 'zz', 'abab').current).toBe(-1)
  })

  it('recomputes on case-sensitivity change', () => {
    const base = withQuery(emptyFind(), 'ab', 'Abab')
    expect(base.matches).toHaveLength(2)
    expect(withCaseSensitive(base, true, 'Abab').matches).toHaveLength(1)
  })

  it('withReplace stores the replacement without touching matches', () => {
    const base = withQuery(emptyFind(), 'a', 'aa')
    const next = withReplace(base, 'X')
    expect(next.replace).toBe('X')
    expect(next.matches).toBe(base.matches)
    expect(base.replace).toBe('')
  })

  it('wraps next and prev indices', () => {
    const s = withCurrent(withQuery(emptyFind(), 'a', 'aaa'), 2)
    expect(nextIndex(s)).toBe(0)
    expect(prevIndex(withCurrent(s, 0))).toBe(2)
  })

  it('returns -1 from next/prev when there are no matches', () => {
    expect(nextIndex(emptyFind())).toBe(-1)
    expect(prevIndex(emptyFind())).toBe(-1)
  })

  it('applyReplaceAll replaces every match without mutating the input', () => {
    const text = 'cat cat cat'
    const matches = withQuery(emptyFind(), 'cat', text).matches
    expect(applyReplaceAll(text, matches, 'dog')).toBe('dog dog dog')
    expect(text).toBe('cat cat cat')
  })

  it('applyReplaceAll handles replacements of a different length', () => {
    const text = 'a-a-a'
    const matches = withQuery(emptyFind(), 'a', text).matches
    expect(applyReplaceAll(text, matches, 'XYZ')).toBe('XYZ-XYZ-XYZ')
  })
})
