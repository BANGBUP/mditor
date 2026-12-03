/** What a "표 합계" run did, so the app layer can show the right feedback. */
export type TableSumOutcome =
  | { readonly kind: 'none' }
  | { readonly kind: 'empty' }
  | {
      readonly kind: 'placed'
      /** Existing rows whose cells were filled. */
      readonly filled: number
      /** New rows inserted (below the selection, or past the table end). */
      readonly inserted: number
      readonly excluded: number
      readonly inferred: number
    }
  | { readonly kind: 'appended'; readonly rows: number; readonly excluded: number; readonly inferred: number }
  | { readonly kind: 'preview'; readonly column: PreviewColumn; readonly excluded: number }

/** What a single non-empty cell (no range) does: the ∑ button previews the
 *  column; a context-menu pick writes a summary row at the table's end. */
export type FilledCellAction = 'preview' | 'append'

/** The current column's totals, shown in a popover when nothing is being written. */
export interface PreviewColumn {
  readonly header: string
  readonly sum: string
  readonly avg: string
  readonly count: string
}
