import { describe, expect, it } from 'vitest'
import { align, DP_CELL_LIMIT } from '../../../src/preserve/align'
import { splitFrontmatter } from '../../../src/preserve/frontmatter'
import { splitBlocks } from '../../../src/preserve/split'

const eq = (x: string, y: string) => (x === y ? 1 : 0)

describe('align', () => {
  it('matches identical sequences fully', () => {
    expect(align(['a', 'b'], ['a', 'b'], eq, 1)).toEqual([[0, 0], [1, 1]])
  })

  it('finds the longest common subsequence in the middle', () => {
    expect(align(['a', 'x', 'b', 'c'], ['a', 'b', 'y', 'c'], eq, 1)).toEqual([[0, 0], [2, 1], [3, 3]])
  })

  it('prefers higher scoring matches', () => {
    const score = (x: string, y: string) => (x === y ? 3 : x[0] === y[0] ? 1 : 0)
    expect(align(['p1', 'p2'], ['p2'], score, 3)).toEqual([[1, 0]])
  })

  it('returns no pairs when nothing matches', () => {
    expect(align(['a'], ['b'], eq, 1)).toEqual([])
    expect(align([], ['b'], eq, 1)).toEqual([])
  })

  it('falls back to a diagonal match for huge inputs', () => {
    const size = Math.ceil(Math.sqrt(DP_CELL_LIMIT)) + 2
    const a = Array.from({ length: size }, (_, i) => (i % 2 ? 'x' : `a${i}`))
    const b = Array.from({ length: size }, (_, i) => (i % 2 ? 'x' : `b${i}`))
    const pairs = align(a, b, eq, 1)
    expect(pairs.length).toBe(Math.floor(size / 2))
    expect(pairs[0]).toEqual([1, 1])
  })

  it('accepts only exact pairs in the diagonal fallback', () => {
    const size = Math.ceil(Math.sqrt(DP_CELL_LIMIT)) + 2
    const a = Array.from({ length: size }, (_, i) => `a${i}`)
    const b = Array.from({ length: size }, (_, i) => `b${i}`)
    const weak = (x: string, y: string) => (x[0] !== y[0] ? 1 : 3)
    expect(align(a, b, weak, 3)).toEqual([])
  })
})

describe('splitBlocks', () => {
  it('keeps lead, gaps and tail exactly', () => {
    const doc = splitBlocks('\n\n# a\n\n\ntext\n')
    expect(doc.lead).toBe('\n\n')
    expect(doc.blocks.map((b) => b.type)).toEqual(['heading', 'paragraph'])
    expect(doc.gaps).toEqual(['\n\n\n'])
    expect(doc.tail).toBe('\n')
  })

  it('treats a blank document as lead only', () => {
    expect(splitBlocks('\n \n')).toEqual({ lead: '\n \n', blocks: [], gaps: [], tail: '' })
  })
})

describe('splitFrontmatter', () => {
  it('splits yaml and toml front matter', () => {
    expect(splitFrontmatter('---\na: 1\n---\nbody')).toEqual({ frontmatter: '---\na: 1\n---\n', body: 'body' })
    expect(splitFrontmatter('+++\na = 1\n+++\n')).toEqual({ frontmatter: '+++\na = 1\n+++\n', body: '' })
  })

  it('leaves documents without front matter alone', () => {
    expect(splitFrontmatter('# hi\n---\n')).toEqual({ frontmatter: '', body: '# hi\n---\n' })
  })

  it('does not mistake a leading horizontal rule for front matter', () => {
    const text = '---\nJust a paragraph between rules.\n---\n'
    expect(splitFrontmatter(text)).toEqual({ frontmatter: '', body: text })
  })
})
