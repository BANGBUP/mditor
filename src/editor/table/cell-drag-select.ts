import type { ResolvedPos } from '@milkdown/kit/prose/model'
import type { EditorView } from '@milkdown/kit/prose/view'
import { CellSelection, cellAround, inSameTable } from '@milkdown/kit/prose/tables'

/** Px band near a cell's side edges reserved for column resizing, so a grab there
 *  starts a resize (handled by prosemirror-tables) rather than a range select. */
const RESIZE_EDGE = 6

/** Resolves the table cell under a viewport point, or null when none is there. */
function cellAt(view: EditorView, clientX: number, clientY: number): ResolvedPos | null {
  const found = view.posAtCoords({ left: clientX, top: clientY })
  if (!found) return null
  const { inside, pos } = found
  return (inside >= 0 ? cellAround(view.state.doc.resolve(inside)) : null) ?? cellAround(view.state.doc.resolve(pos))
}

/** True when the point sits in the resize band at a cell's left or right edge. */
function nearSideEdge(view: EditorView, target: EventTarget | null, clientX: number): boolean {
  let dom = target as HTMLElement | null
  while (dom && dom !== view.dom) {
    if (dom.nodeName === 'TD' || dom.nodeName === 'TH') {
      const rect = dom.getBoundingClientRect()
      return clientX - rect.left <= RESIZE_EDGE || rect.right - clientX <= RESIZE_EDGE
    }
    dom = dom.parentElement
  }
  return false
}

/**
 * Makes a mouse drag across table cells select the covered cell range (row/column
 * block) instead of flowing a browser text selection through the cells.
 *
 * Crepe renders tables with a custom node view whose overlay handles make the
 * built-in prosemirror-tables drag selection unreliable, so this installs an
 * explicit handler: on a plain drag that leaves the starting cell it sets a
 * CellSelection (and suppresses the native text selection); a drag that stays
 * inside one cell is left alone, so selecting text within a cell still works.
 * Returns a teardown that removes every listener.
 */
export function installCellDragSelect(view: EditorView, root: HTMLElement): () => void {
  let anchor: ResolvedPos | null = null

  const onMouseMove = (event: MouseEvent): void => {
    if (!anchor) return
    // The button was released where we never saw the mouseup (e.g. outside the
    // window): end the drag instead of letting a plain hover extend the range.
    if ((event.buttons & 1) === 0) {
      onMouseUp()
      return
    }
    const head = cellAt(view, event.clientX, event.clientY)
    if (!head || head.pos === anchor.pos || !inSameTable(anchor, head)) return
    event.preventDefault()
    const selection = new CellSelection(anchor, head)
    if (!view.state.selection.eq(selection)) view.dispatch(view.state.tr.setSelection(selection))
  }

  const onMouseUp = (): void => {
    anchor = null
    window.removeEventListener('mousemove', onMouseMove, true)
    window.removeEventListener('mouseup', onMouseUp, true)
  }

  const onMouseDown = (event: MouseEvent): void => {
    if (event.button !== 0 || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return
    const target = event.target as HTMLElement | null
    // Leave Crepe's row/column handles, their buttons and the resize band alone.
    if (target?.closest('[data-role], .cell-handle, button')) return
    if (nearSideEdge(view, target, event.clientX)) return
    const start = cellAt(view, event.clientX, event.clientY)
    if (!start) return
    anchor = start
    window.addEventListener('mousemove', onMouseMove, true)
    window.addEventListener('mouseup', onMouseUp, true)
  }

  root.addEventListener('mousedown', onMouseDown, true)

  return () => {
    root.removeEventListener('mousedown', onMouseDown, true)
    window.removeEventListener('mousemove', onMouseMove, true)
    window.removeEventListener('mouseup', onMouseUp, true)
    anchor = null
  }
}
