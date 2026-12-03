import type { EditorView } from '@codemirror/view'
import { summaryUpdate, type SummaryKind } from '../../table/compute'
import type { EffortConfig } from '../../table/effort'
import { rowToMarkdown, tableAround } from '../../table/markdown'
import type { TableSumOutcome } from './outcome'

/**
 * "표 합계" in source mode: raw markdown has no cell selection, so the action
 * writes (or updates in place) the requested summary rows at the end of the
 * table the cursor sits in.
 */
export function runSourceTableSum(view: EditorView, cfg: EffortConfig, kinds: readonly SummaryKind[]): TableSumOutcome {
  const { doc } = view.state
  const lines = doc.toString().split('\n')
  const cursorLine = doc.lineAt(view.state.selection.main.head).number - 1
  const table = tableAround(lines, cursorLine)
  if (!table) return { kind: 'none' }

  const update = summaryUpdate(table.grid, cfg, kinds)
  if (!update) return { kind: 'empty' }

  const body = update.rows.map(rowToMarkdown).join('\n')
  if (update.replace > 0) {
    // Replace this feature's own summary lines at the table's end (re-run = update).
    const from = doc.line(table.end - update.replace + 2).from
    const to = doc.line(table.end + 1).to
    view.dispatch({ changes: { from, to, insert: body }, scrollIntoView: true })
  } else {
    view.dispatch({ changes: { from: doc.line(table.end + 1).to, insert: `\n${body}` }, scrollIntoView: true })
  }
  return { kind: 'appended', rows: update.rows.length, excluded: update.excluded, inferred: update.inferred }
}
