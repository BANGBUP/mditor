import type { Node as ProseNode } from '@milkdown/kit/prose/model'
import type { EditorView } from '@milkdown/kit/prose/view'
import { cellSum, columnSummary, summaryRows, trailingSummaryCount, type Grid, type SummaryKind } from '../../table/compute'
import type { EffortConfig } from '../../table/effort'
import type { TableSumOutcome } from './outcome'

interface TableContext {
  readonly table: ProseNode
  readonly tableStart: number
  readonly rowIndex: number
  readonly colIndex: number
  readonly rangeSelected: boolean
}

function findTable(view: EditorView): TableContext | null {
  const { selection } = view.state
  const $from = selection.$from
  let depth = $from.depth
  while (depth > 0 && $from.node(depth).type.name !== 'table') depth -= 1
  const table = $from.node(depth)
  if (table.type.name !== 'table') return null
  // A drag across cells is a prosemirror-tables CellSelection (carries $anchorCell).
  // A single selected cell has anchor === head, so treat only a multi-cell span
  // as a range; a lone cell falls through to the empty-cell / preview behaviour.
  const cellSel = selection as unknown as { $anchorCell?: { pos: number }; $headCell?: { pos: number } }
  const rangeSelected =
    cellSel.$anchorCell !== undefined && cellSel.$headCell !== undefined && cellSel.$anchorCell.pos !== cellSel.$headCell.pos
  return {
    table,
    tableStart: $from.before(depth),
    rowIndex: $from.index(depth),
    colIndex: depth + 1 <= $from.depth ? $from.index(depth + 1) : 0,
    rangeSelected,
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

/** Writes the summary rows, replacing any summary rows already at the table's
 *  end so a re-run updates them in place instead of stacking duplicates. */
function writeRows(view: EditorView, ctx: TableContext, newRows: readonly string[][], replaceTrailing: number): void {
  const { schema } = view.state
  const rowType = schema.nodes.table_row
  const cellType = schema.nodes.table_cell
  const paraType = schema.nodes.paragraph
  if (!rowType || !cellType || !paraType) throw new Error('이 표 형식에는 합계를 추가할 수 없습니다')

  const makeCell = (text: string): ProseNode =>
    cellType.createChecked(null, text ? paraType.createChecked(null, schema.text(text)) : paraType.createChecked())
  const rowNodes = newRows.map((cells) => rowType.createChecked(null, cells.map(makeCell)))

  const { table, tableStart } = ctx
  const firstReplaced = table.childCount - replaceTrailing
  let from = tableStart + 1
  for (let i = 0; i < firstReplaced; i += 1) from += table.child(i).nodeSize
  const to = tableStart + table.nodeSize - 1
  view.dispatch(view.state.tr.replaceWith(from, to, rowNodes).scrollIntoView())
}

/** Appends (or updates) the whole-table summary rows for every numeric column. */
export function appendTableSummary(view: EditorView, cfg: EffortConfig, kinds: readonly SummaryKind[]): TableSumOutcome {
  const ctx = findTable(view)
  if (!ctx) return { kind: 'none' }
  const grid = toGrid(ctx.table)
  const out = summaryRows(grid, cfg, kinds)
  if (!out) return { kind: 'empty' }
  writeRows(view, ctx, out.rows, trailingSummaryCount(grid))
  return { kind: 'appended', rows: out.rows.length, excluded: out.excluded }
}

/**
 * Runs "표 합계" in the WYSIWYG editor. A selected cell range (when the table
 * plugin reports one) appends summary rows; an empty cell receives its column's
 * total; any other in-cell cursor yields a preview (whose popover offers the
 * append action, since Crepe does not reliably expose a cell-range selection).
 */
export function runTableSum(view: EditorView, cfg: EffortConfig, kinds: readonly SummaryKind[]): TableSumOutcome {
  const ctx = findTable(view)
  if (!ctx) return { kind: 'none' }
  if (ctx.rangeSelected) return appendTableSummary(view, cfg, kinds)

  const grid = toGrid(ctx.table)
  const cellText = grid[ctx.rowIndex]?.[ctx.colIndex] ?? ''
  if (ctx.rowIndex >= 1 && cellText.trim() === '') {
    const sum = cellSum(grid, ctx.colIndex, ctx.rowIndex, cfg)
    if (!sum) return { kind: 'empty' }
    view.dispatch(view.state.tr.insertText(sum.text).scrollIntoView())
    return { kind: 'filled', excluded: sum.excluded }
  }

  const column = columnSummary(grid, ctx.colIndex, cfg)
  if (!column) return { kind: 'empty' }
  return { kind: 'preview', column, excluded: column.excluded }
}
