import { aggregateColumn, type ColumnResult } from './aggregate'
import type { EffortConfig } from './effort'
import { formatValue } from './format'
import { MESSAGES, t, type Messages } from '../i18n'

export type SummaryKind = 'sum' | 'avg' | 'count'

export const SUMMARY_KINDS: readonly SummaryKind[] = ['sum', 'avg', 'count']
/** The label written into a summary row of `kind`, in the UI language. */
export function summaryLabel(kind: SummaryKind): string {
  return t().table.kinds[kind]
}

/** Summary labels this app writes → their kind: the current UI language's,
 *  plus Korean (the original labels), so a Korean document is still updated in
 *  place in the English UI, while an English "Count" row typed by hand in the
 *  Korean UI stays data. */
function ownLabels(): ReadonlyMap<string, SummaryKind> {
  const labelsOf = (messages: Messages) => SUMMARY_KINDS.map((kind) => [messages.table.kinds[kind], kind] as const)
  return new Map([...labelsOf(MESSAGES.ko), ...labelsOf(t())])
}

/** A table grid including its header row at index 0. */
export type Grid = readonly (readonly string[])[]

// A row whose first filled cell reads like a total ("합계", "총 M/D", "소계",
// "Total (M/D)"…). A Korean label must be followed by a space/bracket/unit so a
// name like "총무팀" is not one; an English label must be a whole word with at
// most an effort-unit tail, so "Summer", "Counter" or "Average Joe" stay data.
// Literals and bounded quantifiers only, so matching is linear.
const TOTAL_LABEL =
  /^(?:(?:합계|소계|총계|총합|총|평균|개수)(?:[\s(:]|[A-Za-z/]*$)|(?:subtotal|total|sum|average|avg|count)(?![A-Za-z])\s?:?\s?(?:\(?m\/?[hdm]\)?)?$)/i

function firstFilled(row: readonly string[]): string {
  return row.find((cell) => cell.trim() !== '')?.trim() ?? ''
}

/** True when a row is a total/summary row (ours or the document's own), so it
 *  is never counted as data — summing it again would double the total. */
export function isSummaryRow(row: readonly string[]): boolean {
  return TOTAL_LABEL.test(firstFilled(row))
}

/** Which kind a summary row holds, judged by its label: an average or count
 *  label, else any total ("총 M/D", "소계"…) is a sum. Null for a data row. */
export function summaryKindOf(row: readonly string[]): SummaryKind | null {
  if (!isSummaryRow(row)) return null
  const label = firstFilled(row)
  if (/^(?:평균|average|avg)/i.test(label)) return 'avg'
  if (/^(?:개수|count)/i.test(label)) return 'count'
  return 'sum'
}

/** How many rows at the end are summary rows this feature wrote (exact
 *  합계/평균/개수 label), so a re-run updates them in place. */
export function trailingOwnCount(grid: Grid, labelCol = 0): number {
  const own = ownLabels()
  let n = 0
  for (let row = grid.length - 1; row >= 1 && own.has((grid[row][labelCol] ?? '').trim()); row -= 1) n += 1
  return n
}

/** Which rows are totals, computed once per run (not once per column). */
function totalRows(grid: Grid): readonly boolean[] {
  return grid.map(isSummaryRow)
}

/** Data cells of one column between two rows (header and total rows skipped). */
function columnCells(grid: Grid, totals: readonly boolean[], col: number, fromRow = 1, toRow = grid.length): string[] {
  const cells: string[] = []
  for (let row = Math.max(1, fromRow); row < Math.min(toRow, grid.length); row += 1) {
    if (!totals[row]) cells.push(grid[row][col] ?? '')
  }
  return cells
}

/** Where values for a range [top, bottom) go: right below it, or onto the
 *  total row(s) the drag itself ended on, so they are updated, not duplicated. */
export function placementStart(grid: Grid, top: number, bottom: number): number {
  let start = bottom
  while (start - 1 > top && grid[start - 1] && isSummaryRow(grid[start - 1])) start -= 1
  return start
}

function valueFor(result: ColumnResult, kind: SummaryKind): string {
  if (kind === 'count') return formatValue(result.count, null)
  return formatValue(kind === 'sum' ? result.sum : result.avg, result.unit)
}

/** One summary kind's formatted value for each column that had numbers. */
export interface KindValues {
  readonly kind: SummaryKind
  readonly cells: ReadonlyMap<number, string>
}

export interface RangeResult {
  readonly values: readonly KindValues[]
  /** Non-numeric cells skipped. */
  readonly excluded: number
  /** Unitless numbers read as their column's effort unit. */
  readonly inferred: number
}

/**
 * Aggregates the given columns over rows [fromRow, toRow) — a dragged cell range,
 * or the cells above an empty target cell. Returns null when no column has a number.
 */
export function rangeSummary(
  grid: Grid,
  cols: readonly number[],
  fromRow: number,
  toRow: number,
  cfg: EffortConfig,
  kinds: readonly SummaryKind[],
): RangeResult | null {
  const results = new Map<number, ColumnResult>()
  const totals = totalRows(grid)
  let excluded = 0
  let inferred = 0
  for (const col of cols) {
    const result = aggregateColumn(columnCells(grid, totals, col, fromRow, toRow), cfg)
    if (!result) continue
    results.set(col, result)
    excluded += result.excluded
    inferred += result.inferred
  }
  if (results.size === 0) return null
  const values = kinds.map((kind) => ({
    kind,
    cells: new Map([...results].map(([col, result]) => [col, valueFor(result, kind)] as const)),
  }))
  return { values, excluded, inferred }
}

/** A write the editor performs: fill cells of an existing row, or insert a row. */
export type Placement =
  | { readonly type: 'fill'; readonly row: number; readonly cells: ReadonlyMap<number, string> }
  | { readonly type: 'insert'; readonly row: number; readonly cells: readonly string[] }

/** A wholly empty row. A row with only a name (e.g. a project with no numbers
 *  yet) is data, not blank, and is never written into. */
function isBlank(row: readonly string[]): boolean {
  return row.every((cell) => cell.trim() === '')
}

/**
 * Plans where each kind's values go, walking down from `startRow`:
 * - a summary row of the same kind (e.g. the table's own "총 M/D" row for a sum)
 *   is updated in place, so a re-run never stacks duplicates;
 * - a summary row of another kind is stepped over, never overwritten;
 * - a blank row is filled (and labelled);
 * - anything else — a data row, or past the table's end — gets a new labelled
 *   row inserted there, so data is never overwritten.
 * With `forceFirst` the first kind fills `startRow` regardless: the empty cell
 * the user explicitly chose.
 */
export function planBelow(
  grid: Grid,
  startRow: number,
  values: readonly KindValues[],
  forceFirst = false,
  labelCol = 0,
): Placement[] {
  const width = grid[0]?.length ?? 0
  const work = grid.map((row) => [...row])
  const plan: Placement[] = []
  let start = startRow

  const fill = (row: number, cells: ReadonlyMap<number, string>): void => {
    plan.push({ type: 'fill', row, cells })
    cells.forEach((text, col) => (work[row][col] = text))
  }

  values.forEach(({ kind, cells: raw }, index) => {
    // The label column keeps the row's label; a value written over it would turn
    // the summary row into data that the next run counts again. Only a lone
    // label-column value (nothing else selected) is written there.
    const cells = raw.size > 1 ? new Map([...raw].filter(([col]) => col !== labelCol)) : raw
    const labelled = cells.has(labelCol) ? cells : new Map([...cells, [labelCol, summaryLabel(kind)]])
    if (forceFirst && index === 0 && work[start]) {
      fill(start, cells)
      start += 1
      return
    }

    // The run of summary rows below the start: update this kind's row wherever
    // it sits in the run, else add a row after the run.
    let end = start
    while (work[end] && isSummaryRow(work[end])) end += 1
    const own = work.slice(start, end).findIndex((row) => summaryKindOf(row) === kind)
    if (own >= 0) {
      fill(start + own, cells)
    } else if (work[end] && isBlank(work[end])) {
      fill(end, labelled)
    } else {
      const inserted = Array.from({ length: width }, (_unused, col) => labelled.get(col) ?? '')
      plan.push({ type: 'insert', row: end, cells: inserted })
      work.splice(end, 0, inserted)
    }
  })
  return plan
}

export interface SummaryUpdate {
  /** Replacement for the trailing own summary rows (re-run updates in place). */
  readonly rows: string[][]
  /** How many trailing rows the new rows replace. */
  readonly replace: number
  readonly excluded: number
  readonly inferred: number
}

/**
 * Builds whole-table 합계/평균/개수 rows for the requested kinds. Rows this
 * feature wrote earlier are updated in place; kinds not requested keep their
 * existing row, and missing kinds are appended. Returns null when no column
 * has a number.
 */
export function summaryUpdate(grid: Grid, cfg: EffortConfig, kinds: readonly SummaryKind[], labelCol = 0): SummaryUpdate | null {
  const cols = Array.from({ length: grid[0]?.length ?? 0 }, (_unused, col) => col).filter((col) => col !== labelCol)
  const range = rangeSummary(grid, cols, 1, grid.length, cfg, kinds)
  if (!range) return null

  const width = grid[0].length
  const rowFor = (values: KindValues, label: string): string[] =>
    Array.from({ length: width }, (_unused, col) => (col === labelCol ? label : (values.cells.get(col) ?? '')))
  const fresh = new Map(range.values.map((values) => [values.kind, values] as const))

  const replace = trailingOwnCount(grid, labelCol)
  const labelOf = (row: readonly string[]): string => (row[labelCol] ?? '').trim()
  // An existing row keeps its label (whatever language wrote it); only its values change.
  const own = ownLabels()
  const kept = grid.slice(grid.length - replace).map((row) => {
    const kind = own.get(labelOf(row))
    const values = kind ? fresh.get(kind) : undefined
    return values ? rowFor(values, labelOf(row)) : [...row]
  })
  const present = new Set(kept.map((row) => own.get(labelOf(row))))
  const added = range.values.filter((values) => !present.has(values.kind)).map((values) => rowFor(values, summaryLabel(values.kind)))
  return { rows: [...kept, ...added], replace, excluded: range.excluded, inferred: range.inferred }
}

export interface ColumnSummary {
  readonly header: string
  readonly sum: string
  readonly avg: string
  readonly count: string
  readonly excluded: number
}

/** Formatted 합계/평균/개수 for one column (for a read-only preview), or null. */
export function columnSummary(grid: Grid, col: number, cfg: EffortConfig): ColumnSummary | null {
  const result = aggregateColumn(columnCells(grid, totalRows(grid), col), cfg)
  if (!result) return null
  return {
    header: grid[0]?.[col] ?? '',
    sum: valueFor(result, 'sum'),
    avg: valueFor(result, 'avg'),
    count: valueFor(result, 'count'),
    excluded: result.excluded,
  }
}
