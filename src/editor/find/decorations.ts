import { Decoration, DecorationSet } from '@milkdown/kit/prose/view'
import type { Match } from '../../search/find'
import type { TextMap } from './offsets'

/** Highlights for every match, with the current one marked for emphasis. */
export function buildDecorations(map: TextMap, matches: readonly Match[], current: number): DecorationSet {
  if (matches.length === 0) return DecorationSet.empty
  const decorations = matches.map((match, index) =>
    Decoration.inline(map.posAt(match.from), map.posAt(match.to), {
      class: index === current ? 'search-match search-match-current' : 'search-match',
    }),
  )
  return DecorationSet.create(map.doc, decorations)
}
