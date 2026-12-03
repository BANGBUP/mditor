import type { Node as ProseNode } from '@milkdown/kit/prose/model'
import { TextSelection, type EditorState, type Transaction } from '@milkdown/kit/prose/state'
import {
  addColumnAfter,
  addColumnBefore,
  deleteColumn,
  deleteRow,
  isInTable,
  selectedRect,
  TableMap,
  type TableRect,
} from '@milkdown/kit/prose/tables'
import type { EditorView } from '@milkdown/kit/prose/view'

/** Row/column edits offered by the table context menu. */
export type TableEdit = 'rowAbove' | 'rowBelow' | 'colLeft' | 'colRight' | 'deleteRows' | 'deleteCols'

/** The selected rectangle (bottom/right exclusive) and the table's size. */
export interface TableShape {
  readonly top: number
  readonly bottom: number
  readonly left: number
  readonly right: number
  readonly rows: number
  readonly cols: number
}

/**
 * Which edits keep a valid GFM table: row 0 is the one header row, so nothing
 * goes above it and it is never deleted; at least one body row and one column
 * always remain.
 */
export function allowedEdits(shape: TableShape): ReadonlySet<TableEdit> {
  const edits: TableEdit[] = ['rowBelow', 'colLeft', 'colRight']
  if (shape.top >= 1) edits.push('rowAbove')
  if (shape.top >= 1 && shape.bottom - shape.top < shape.rows - 1) edits.push('deleteRows')
  if (shape.right - shape.left < shape.cols) edits.push('deleteCols')
  return new Set(edits)
}

function rectOf(state: EditorState): TableRect | null {
  return isInTable(state) ? selectedRect(state) : null
}

/** The edits allowed at the current selection (none outside a table). */
export function tableEditsAt(state: EditorState): ReadonlySet<TableEdit> {
  const rect = rectOf(state)
  if (!rect) return new Set()
  return allowedEdits({
    top: rect.top,
    bottom: rect.bottom,
    left: rect.left,
    right: rect.right,
    rows: rect.map.height,
    cols: rect.map.width,
  })
}

/** Inserts an empty body row at index `at`, aligned like the header, and puts the caret in it. */
function insertRow(view: EditorView, rect: TableRect, at: number): boolean {
  const { table_row: rowType, table_cell: cellType } = view.state.schema.nodes
  if (!rowType || !cellType) return false
  const header: ProseNode = rect.table.child(0)
  const cells = Array.from({ length: rect.map.width }, (_unused, col) =>
    cellType.createAndFill(col < header.childCount ? { alignment: header.child(col).attrs.alignment } : null),
  )
  if (cells.some((c) => c === null)) return false
  let pos = rect.tableStart
  for (let r = 0; r < at; r += 1) pos += rect.table.child(r).nodeSize
  const tr = view.state.tr.insert(pos, rowType.create(null, cells as ProseNode[]))
  tr.setSelection(TextSelection.near(tr.doc.resolve(pos + 1)))
  view.dispatch(tr.scrollIntoView())
  return true
}

type Command = (state: EditorState, dispatch?: (tr: Transaction) => void) => boolean

/** Runs a delete command, then puts the caret back into the table at the nearest
 *  surviving cell (the commands leave it wherever the deleted cells were). */
function deleteKeepingCaret(view: EditorView, rect: TableRect, command: Command): boolean {
  let captured: Transaction | undefined
  if (!command(view.state, (tr) => (captured = tr)) || !captured) return false
  const tr: Transaction = captured
  const table = tr.doc.nodeAt(rect.tableStart - 1)
  if (table) {
    const map = TableMap.get(table)
    const row = Math.min(rect.top, map.height - 1)
    const col = Math.min(rect.left, map.width - 1)
    const cellPos = rect.tableStart + map.positionAt(row, col, table)
    tr.setSelection(TextSelection.near(tr.doc.resolve(cellPos + 1)))
  }
  view.dispatch(tr.scrollIntoView())
  return true
}

/** Puts the caret in the cell at a screen point (used before the context menu). */
export function selectCellAt(view: EditorView, x: number, y: number): void {
  const hit = view.posAtCoords({ left: x, top: y })
  if (!hit) return
  const selection = TextSelection.near(view.state.doc.resolve(hit.pos))
  if (!selection.eq(view.state.selection)) view.dispatch(view.state.tr.setSelection(selection))
}

/** Applies a row/column edit at the current selection; false when it is not allowed here. */
export function applyTableEdit(view: EditorView, edit: TableEdit): boolean {
  const rect = rectOf(view.state)
  if (!rect || !tableEditsAt(view.state).has(edit)) return false
  const dispatch = view.dispatch.bind(view)
  switch (edit) {
    case 'rowAbove':
      return insertRow(view, rect, rect.top)
    case 'rowBelow':
      return insertRow(view, rect, rect.bottom)
    case 'colLeft':
      return addColumnBefore(view.state, dispatch)
    case 'colRight':
      return addColumnAfter(view.state, dispatch)
    case 'deleteRows':
      return deleteKeepingCaret(view, rect, deleteRow)
    case 'deleteCols':
      return deleteKeepingCaret(view, rect, deleteColumn)
  }
}
