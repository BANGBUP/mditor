import { unified } from 'unified'
import remarkParse from 'remark-parse'
import remarkGfm from 'remark-gfm'

/** One top-level markdown block with its exact source slice. */
export interface Block {
  readonly type: string
  readonly text: string
}

/**
 * A markdown document cut into top-level blocks.
 * `gaps[i]` is the exact text between block i and block i+1.
 */
export interface SplitDoc {
  readonly lead: string
  readonly blocks: readonly Block[]
  readonly gaps: readonly string[]
  readonly tail: string
}

const parser = unified().use(remarkParse).use(remarkGfm)

interface Positioned {
  type: string
  position?: { start: { offset?: number }; end: { offset?: number } }
}

export function splitBlocks(md: string): SplitDoc {
  const tree = parser.parse(md) as unknown as { children: Positioned[] }
  const ranges = tree.children
    .map((node) => ({
      type: node.type,
      start: node.position?.start.offset,
      end: node.position?.end.offset,
    }))
    .filter((r): r is { type: string; start: number; end: number } =>
      typeof r.start === 'number' && typeof r.end === 'number',
    )

  if (ranges.length === 0) {
    return { lead: md, blocks: [], gaps: [], tail: '' }
  }

  const blocks = ranges.map((r) => ({ type: r.type, text: md.slice(r.start, r.end) }))
  const gaps = ranges.slice(1).map((r, i) => md.slice(ranges[i].end, r.start))
  return {
    lead: md.slice(0, ranges[0].start),
    blocks,
    gaps,
    tail: md.slice(ranges[ranges.length - 1].end),
  }
}
