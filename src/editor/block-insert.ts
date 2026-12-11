import type { Fragment } from '@milkdown/kit/prose/model'
import { TextSelection, type EditorState, type Transaction } from '@milkdown/kit/prose/state'

export interface BlockInsert {
  readonly tr: Transaction
  /** Start and end of the inserted blocks in the new document. */
  readonly from: number
  readonly to: number
}

/**
 * With the caret on an empty line whose container accepts `blocks` as they are,
 * replaces that line with them, so a paste doesn't leave a stray empty paragraph
 * (saved as `<br />`) above what was pasted. Returns null anywhere else.
 */
export function replaceEmptyLine(state: EditorState, blocks: Fragment): BlockInsert | null {
  const { $from, empty } = state.selection
  if (!empty || $from.depth === 0 || !$from.parent.isTextblock || $from.parent.content.size > 0) return null
  const index = $from.index(-1)
  if (!$from.node(-1).canReplace(index, index + 1, blocks)) return null
  const from = $from.before()
  const after = $from.after()
  const tr = state.tr.replaceWith(from, after, blocks)
  const to = tr.mapping.map(after, 1)
  tr.setSelection(TextSelection.near(tr.doc.resolve(to), -1)).scrollIntoView()
  return { tr, from, to }
}
