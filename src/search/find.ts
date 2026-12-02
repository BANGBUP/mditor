/** A match as half-open character offsets into the searched text. */
export interface Match {
  readonly from: number
  readonly to: number
}

export interface FindOptions {
  readonly caseSensitive: boolean
  readonly wholeWord?: boolean
}

const WORD = /[\p{L}\p{N}_]/u

function isBoundary(text: string, index: number): boolean {
  if (index < 0 || index >= text.length) return true
  return !WORD.test(text[index])
}

/**
 * All non-overlapping matches of `query` in `text`, left to right. An empty
 * query matches nothing. `wholeWord` requires a non-word character (or the
 * string edge) on both sides of the match.
 */
export function findMatches(text: string, query: string, opts: FindOptions): readonly Match[] {
  if (query === '') return []
  const haystack = opts.caseSensitive ? text : text.toLowerCase()
  const needle = opts.caseSensitive ? query : query.toLowerCase()
  const matches: Match[] = []
  let from = haystack.indexOf(needle)
  while (from !== -1) {
    const to = from + needle.length
    if (!opts.wholeWord || (isBoundary(text, from - 1) && isBoundary(text, to))) {
      matches.push({ from, to })
    }
    from = haystack.indexOf(needle, from + needle.length)
  }
  return matches
}
