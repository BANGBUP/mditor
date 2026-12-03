import type { EffortConfig } from '../table/effort'
import type { SummaryKind } from '../table/compute'
import type { FilledCellAction, TableSumOutcome } from './table/outcome'

/** Common surface of the WYSIWYG and source editors. */
export interface EditorHandle {
  getMarkdown(): string
  focus(): void
  /** Inserts text at the current selection (e.g. a picked symbol); works in table cells. */
  insertText(text: string): void
  /** Runs "표 합계" for the given kinds using the current selection; returns
   *  what it did. `onFilledCell` decides what a lone filled cell does. */
  tableSum(config: EffortConfig, kinds: readonly SummaryKind[], onFilledCell?: FilledCellAction): TableSumOutcome
  /** Appends/updates the table's summary rows for every numeric column. */
  tableAppendSummary(config: EffortConfig, kinds: readonly SummaryKind[]): TableSumOutcome
  /** Scroll position as a fraction 0..1, to keep the place across reloads. */
  getScroll(): number
  setScroll(fraction: number): void
  destroy(): Promise<void>
}

export interface EditorOptions {
  readonly root: HTMLElement
  readonly markdown: string
  readonly onChange: (markdown: string) => void
}
