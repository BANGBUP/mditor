import type { Node as ProseNode, Schema } from '@milkdown/kit/prose/model'
import type { Transaction } from '@milkdown/kit/prose/state'
import { CellSelection, isInTable, selectedRect } from '@milkdown/kit/prose/tables'
import type { EditorView } from '@milkdown/kit/prose/view'
import {
  columnSummary,
  placementStart,
  planBelow,
  rangeSummary,
  summaryUpdate,
  type Grid,
  type Placement,
  type SummaryKind,
} from '../../table/compute'
import type { EffortConfig } from '../../table/effort'
import type { FilledCellAction, TableSumOutcome } from './outcome'
import { t } from '../../i18n'

interface TableContext {
  readonly table: ProseNode
  /** Document position just before the table node. */
  readonly tablePos: number
  readonly left: number
  readonly right: number
  readonly top: number
  readonly bottom: number
  /** A dragged range of more than one cell. */
  readonly range: boolean
}

function findTable(view: EditorView): TableContext | null {
  const { state } = view
  if (!isInTable(state)) return null
  const rect = selectedRect(state)
  const cells = (rect.right - rect.left) * (rect.bottom - rect.top)
  return {
    table: rect.table,
    tablePos: rect.tableStart - 1,
    left: rect.left,
    right: rect.right,
    top: rect.top,
    bottom: rect.bottom,
    range: state.selection instanceof CellSelection && cells > 1,
  }
}

function toGrid(table: ProseNode): Grid {
  const rows: string[][] = []
  table.forEach((row) => {
    const cells: string[] = []
    row.forEach((cell) => cells.push(cell.textContent))
    rows.push(cells)
  })
  return rows
}

function nodeTypes(schema: Schema) {
  const { table_row: row, table_cell: cell, paragraph } = schema.nodes
  if (!row || !cell || !paragraph) throw new Error(t().editor.tableNoSummary)
  const para = (text: string): ProseNode => (text ? paragraph.createChecked(null, schema.text(text)) : paragraph.createChecked())
  return { row, cell, para }
}

/** Position of row `r` (and of its cell `c`) inside the table at `tablePos`. */
function rowPos(table: ProseNode, tablePos: number, r: number): number {
  let pos = tablePos + 1
  for (let i = 0; i < r; i += 1) pos += table.child(i).nodeSize
  return pos
}

function cellPos(table: ProseNode, tablePos: number, r: number, c: number): number {
  const row = table.child(r)
  let pos = rowPos(table, tablePos, r) + 1
  for (let j = 0; j < c; j += 1) pos += row.child(j).nodeSize
  return pos
}

/** Applies a placement plan in one transaction; GFM tables have no merged cells,
 *  so a grid column index is the cell's child index. */
function applyPlan(view: EditorView, tablePos: number, plan: readonly Placement[]): Transaction {
  const types = nodeTypes(view.state.schema)
  const tr = view.state.tr
  const tableNow = (): ProseNode => {
    const node = tr.doc.nodeAt(tablePos)
    if (!node) throw new Error(t().editor.tableNotFound)
    return node
  }

  for (const step of plan) {
    if (step.type === 'fill') {
      step.cells.forEach((text, col) => {
        const table = tableNow()
        const pos = cellPos(table, tablePos, step.row, col)
        const cell = table.child(step.row).child(col)
        tr.replaceWith(pos + 1, pos + cell.nodeSize - 1, types.para(text))
      })
    } else {
      const table = tableNow()
      // New cells take the alignment of the data row above so the column stays aligned.
      const aboveIndex = step.row - 1
      const above = aboveIndex >= 1 && aboveIndex < table.childCount ? table.child(aboveIndex) : null
      const cells = step.cells.map((text, col) =>
        types.cell.createChecked(above && col < above.childCount ? above.child(col).attrs : null, types.para(text)),
      )
      const at = step.row >= table.childCount ? tablePos + table.nodeSize - 1 : rowPos(table, tablePos, step.row)
      tr.insert(at, types.row.createChecked(null, cells))
    }
  }
  return tr
}

function placed(view: EditorView, ctx: TableContext, plan: readonly Placement[], excluded: number, inferred: number): TableSumOutcome {
  view.dispatch(applyPlan(view, ctx.tablePos, plan).scrollIntoView())
  const inserted = plan.filter((step) => step.type === 'insert').length
  return { kind: 'placed', filled: plan.length - inserted, inserted, excluded, inferred }
}

/** Writes (or updates) whole-table summary rows for the given kinds at the end. */
export function appendTableSummary(view: EditorView, cfg: EffortConfig, kinds: readonly SummaryKind[]): TableSumOutcome {
  const ctx = findTable(view)
  if (!ctx) return { kind: 'none' }
  const grid = toGrid(ctx.table)
  const update = summaryUpdate(grid, cfg, kinds)
  if (!update) return { kind: 'empty' }

  const types = nodeTypes(view.state.schema)
  const firstReplaced = ctx.table.childCount - update.replace
  const unchanged = (cells: readonly string[], i: number): boolean =>
    i < update.replace && cells.join('\u0000') === grid[firstReplaced + i].join('\u0000')
  // A kept row the update did not change reuses its node, so its formatting and
  // alignment survive; only rewritten or new rows are rebuilt from text.
  const rowNodes = update.rows.map((cells, i) =>
    unchanged(cells, i)
      ? ctx.table.child(firstReplaced + i)
      : types.row.createChecked(null, cells.map((t) => types.cell.createChecked(null, types.para(t)))),
  )
  const from = rowPos(ctx.table, ctx.tablePos, firstReplaced)
  const to = ctx.tablePos + ctx.table.nodeSize - 1
  view.dispatch(view.state.tr.replaceWith(from, to, rowNodes).scrollIntoView())
  return { kind: 'appended', rows: update.rows.length, excluded: update.excluded, inferred: update.inferred }
}

/**
 * Runs "표 합계" in the WYSIWYG editor with the given kinds:
 * - a dragged cell range: each selected column's values over the selection go
 *   into the row(s) right below it (a blank or total row is filled, otherwise a
 *   row is inserted — data rows are never overwritten);
 * - the cursor in an empty cell: the column's values above it fill that cell
 *   (further kinds go below it);
 * - the cursor in a filled cell: a preview of the column, or (from the context
 *   menu) a summary row at the table's end.
 */
export function runTableSum(
  view: EditorView,
  cfg: EffortConfig,
  kinds: readonly SummaryKind[],
  onFilledCell: FilledCellAction = 'preview',
): TableSumOutcome {
  const ctx = findTable(view)
  if (!ctx) return { kind: 'none' }
  const grid = toGrid(ctx.table)

  if (ctx.range) {
    const cols = Array.from({ length: ctx.right - ctx.left }, (_unused, i) => ctx.left + i)
    const result = rangeSummary(grid, cols, ctx.top, ctx.bottom, cfg, kinds)
    if (!result) return { kind: 'empty' }
    const start = placementStart(grid, ctx.top, ctx.bottom)
    return placed(view, ctx, planBelow(grid, start, result.values), result.excluded, result.inferred)
  }

  const { top: row, left: col } = ctx
  if (row >= 1 && (grid[row]?.[col] ?? '').trim() === '') {
    const result = rangeSummary(grid, [col], 1, row, cfg, kinds)
    if (!result) return { kind: 'empty' }
    return placed(view, ctx, planBelow(grid, row, result.values, true), result.excluded, result.inferred)
  }

  if (onFilledCell === 'append') return appendTableSummary(view, cfg, kinds)
  const column = columnSummary(grid, col, cfg)
  if (!column) return { kind: 'empty' }
  return { kind: 'preview', column, excluded: column.excluded }
}
