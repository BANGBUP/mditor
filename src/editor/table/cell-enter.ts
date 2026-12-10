import { TextSelection } from '@milkdown/kit/prose/state'
import type { EditorView } from '@milkdown/kit/prose/view'

/** Enter or Shift+Enter, not while an IME (e.g. Korean) is composing — that
 *  Enter only commits the composed syllable. */
export function isCellEnter(event: KeyboardEvent): boolean {
  if (event.key !== 'Enter' || event.ctrlKey || event.altKey || event.metaKey) return false
  return !event.isComposing && event.keyCode !== 229
}

/** True when the whole selection lies inside one table cell. */
function inTableCell(selection: TextSelection): boolean {
  const { $from, $to } = selection
  for (let depth = $from.depth; depth > 0; depth -= 1) {
    const role = $from.node(depth).type.spec.tableRole as string | undefined
    if (role === 'cell' || role === 'header_cell') return $to.depth >= depth && $to.node(depth) === $from.node(depth)
  }
  return false
}

/**
 * A table cell holds one paragraph, so Enter cannot split it; instead it inserts
 * a line break (saved as `<br>`). Returns false outside a table cell.
 */
export function insertCellBreak(view: EditorView): boolean {
  const { state } = view
  const { selection } = state
  const hardbreak = state.schema.nodes.hardbreak
  if (!hardbreak || !(selection instanceof TextSelection) || !inTableCell(selection)) return false
  view.dispatch(state.tr.replaceSelectionWith(hardbreak.create(), false).scrollIntoView())
  return true
}

/** Enter / Shift+Enter in a table cell inserts a line break. Returns a teardown. */
export function installCellEnter(view: EditorView, root: HTMLElement): () => void {
  const onKeyDown = (event: KeyboardEvent): void => {
    // Skip an Enter another handler already took (the slash menu runs first, on
    // window) and one typed in a field rather than the text (link editor, inputs).
    if (event.defaultPrevented || !isCellEnter(event)) return
    const target = event.target instanceof Element ? event.target : null
    if (!target || !view.dom.contains(target) || target.closest('input, textarea, select, [contenteditable="false"]')) return
    if (!insertCellBreak(view)) return
    event.preventDefault()
    event.stopPropagation()
  }
  // Capture phase: runs before ProseMirror's and the table block's own Enter handling.
  root.addEventListener('keydown', onKeyDown, true)
  return () => root.removeEventListener('keydown', onKeyDown, true)
}
