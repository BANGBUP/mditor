import type { EditorView } from '@codemirror/view'
import { summaryRows, trailingSummaryCount, type SummaryKind } from '../../table/compute'
import type { EffortConfig } from '../../table/effort'
import { rowToMarkdown, tableAround } from '../../table/markdown'
import type { TableSumOutcome } from './outcome'

/**
 * "표 합계" in source mode: raw markdown has no cell selection, so the only
 * action is to append the summary rows to the table the cursor sits in.
 */
export function runSourceTableSum(view: EditorView, cfg: EffortConfig, kinds: readonly SummaryKind[]): TableSumOutcome {
  const { doc } = view.state
  const lines = doc.toString().split('\n')
  const cursorLine = doc.lineAt(view.state.selection.main.head).number - 1
  const table = tableAround(lines, cursorLine)
  if (!table) return { kind: 'none' }

  const out = summaryRows(table.grid, cfg, kinds)
  if (!out) return { kind: 'empty' }

  const body = out.rows.map(rowToMarkdown).join('\n')
  const trailing = trailingSummaryCount(table.grid)
  if (trailing > 0) {
    // Replace the summary lines already at the table's end (re-run = update).
    const from = doc.line(table.end - trailing + 2).from
    const to = doc.line(table.end + 1).to
    view.dispatch({ changes: { from, to, insert: body }, scrollIntoView: true })
  } else {
    view.dispatch({ changes: { from: doc.line(table.end + 1).to, insert: `\n${body}` }, scrollIntoView: true })
  }
  return { kind: 'appended', rows: out.rows.length, excluded: out.excluded }
}
