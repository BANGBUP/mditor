import { aggregateColumn, type ColumnResult } from './aggregate'
import type { EffortConfig } from './effort'
import { formatValue } from './format'

export type SummaryKind = 'sum' | 'avg' | 'count'

const LABEL: Readonly<Record<SummaryKind, string>> = { sum: '합계', avg: '평균', count: '개수' }
const LABELS: ReadonlySet<string> = new Set(Object.values(LABEL))

/** A table grid including its header row at index 0. */
export type Grid = readonly (readonly string[])[]

/** True when a row is a previously inserted 합계/평균/개수 row. */
export function isSummaryRow(row: readonly string[], labelCol = 0): boolean {
  return LABELS.has((row[labelCol] ?? '').trim())
}

/** How many rows at the end of the grid are summary rows (for in-place update). */
export function trailingSummaryCount(grid: Grid, labelCol = 0): number {
  let n = 0
  for (let row = grid.length - 1; row >= 1 && isSummaryRow(grid[row], labelCol); row -= 1) n += 1
  return n
}

function columnCells(grid: Grid, col: number, labelCol: number, skipRow?: number): string[] {
  const cells: string[] = []
  for (let row = 1; row < grid.length; row += 1) {
    if (row === skipRow || isSummaryRow(grid[row], labelCol)) continue
    cells.push(grid[row][col] ?? '')
  }
  return cells
}

function valueFor(result: ColumnResult, kind: SummaryKind): string {
  if (kind === 'count') return formatValue(result.count, null)
  return formatValue(kind === 'sum' ? result.sum : result.avg, result.unit)
}

export interface SummaryRows {
  readonly rows: string[][]
  /** Column indexes that contributed a value. */
  readonly usedColumns: number[]
  /** Total non-empty cells skipped across all used columns. */
  readonly excluded: number
}

/**
 * Builds the 합계/평균/개수 rows for a whole table: one row per requested kind,
 * the label in the first column and each numeric column's value in place.
 * Returns null when no column has anything to aggregate.
 */
export function summaryRows(grid: Grid, cfg: EffortConfig, kinds: readonly SummaryKind[], labelCol = 0): SummaryRows | null {
  const cols = grid[0]?.length ?? 0
  const results = new Map<number, ColumnResult>()
  let excluded = 0
  for (let col = 0; col < cols; col += 1) {
    const result = aggregateColumn(columnCells(grid, col, labelCol), cfg)
    if (result) {
      results.set(col, result)
      excluded += result.excluded
    }
  }
  const usedColumns = [...results.keys()].filter((col) => col !== labelCol)
  if (usedColumns.length === 0) return null

  const rows = kinds.map((kind) => {
    const row = Array.from({ length: cols }, () => '')
    row[labelCol] = LABEL[kind]
    for (const col of usedColumns) row[col] = valueFor(results.get(col)!, kind)
    return row
  })
  return { rows, usedColumns, excluded }
}

export interface ColumnSummary {
  readonly header: string
  readonly sum: string
  readonly avg: string
  readonly count: string
  readonly excluded: number
}

/** Formatted 합계/평균/개수 for one column (for a read-only preview), or null. */
export function columnSummary(grid: Grid, col: number, cfg: EffortConfig, labelCol = 0): ColumnSummary | null {
  const result = aggregateColumn(columnCells(grid, col, labelCol), cfg)
  if (!result) return null
  return {
    header: grid[0]?.[col] ?? '',
    sum: valueFor(result, 'sum'),
    avg: valueFor(result, 'avg'),
    count: valueFor(result, 'count'),
    excluded: result.excluded,
  }
}

export interface CellSum {
  readonly text: string
  readonly excluded: number
}

/** Sum of one column for insertion into a single (empty) target cell, excluding
 *  the header and the target cell itself. Null when nothing can be summed. */
export function cellSum(grid: Grid, col: number, targetRow: number, cfg: EffortConfig, labelCol = 0): CellSum | null {
  const result = aggregateColumn(columnCells(grid, col, labelCol, targetRow), cfg)
  if (!result) return null
  return { text: valueFor(result, 'sum'), excluded: result.excluded }
}
