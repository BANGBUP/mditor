import type { Node as PMNode } from '@milkdown/kit/prose/model'

interface Segment {
  readonly start: number
  readonly pos: number
  readonly length: number
}

/** Plain text of a ProseMirror doc, with a mapping back to document positions. */
export interface TextMap {
  readonly doc: PMNode
  readonly text: string
  /** The ProseMirror position for a plain-text offset. */
  posAt(offset: number): number
}

/**
 * Flattens a doc to searchable plain text: text nodes concatenated, with a
 * newline between textblocks so matches never span block boundaries. Each text
 * run keeps its document position so offsets map back exactly.
 */
export function textMap(doc: PMNode): TextMap {
  const segments: Segment[] = []
  let text = ''
  doc.descendants((node, pos) => {
    if (node.isTextblock) {
      if (text.length > 0) text += '\n'
      return true
    }
    if (node.isText) {
      const value = node.text ?? ''
      segments.push({ start: text.length, pos, length: value.length })
      text += value
      return false
    }
    return true
  })

  // Segments are sorted by `start`, so a binary search keeps posAt O(log n).
  const posAt = (offset: number): number => {
    if (segments.length === 0) return 0
    let lo = 0
    let hi = segments.length - 1
    while (lo < hi) {
      const mid = (lo + hi + 1) >> 1
      if (segments[mid].start <= offset) lo = mid
      else hi = mid - 1
    }
    const seg = segments[lo]
    if (offset <= seg.start) return seg.pos
    if (offset <= seg.start + seg.length) return seg.pos + (offset - seg.start)
    return seg.pos + seg.length
  }

  return { doc, text, posAt }
}
