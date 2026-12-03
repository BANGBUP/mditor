/** What a "표 합계" run did, so the app layer can show the right feedback. */
export type TableSumOutcome =
  | { readonly kind: 'none' }
  | { readonly kind: 'empty' }
  | { readonly kind: 'filled'; readonly excluded: number }
  | { readonly kind: 'appended'; readonly rows: number; readonly excluded: number }
  | { readonly kind: 'preview'; readonly column: PreviewColumn; readonly excluded: number }

/** The current column's totals, shown in a popover when nothing is being written. */
export interface PreviewColumn {
  readonly header: string
  readonly sum: string
  readonly avg: string
  readonly count: string
}
