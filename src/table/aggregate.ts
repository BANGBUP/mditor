import { fromHours, largestUnit, parseCell, toHours, type CellValue, type EffortConfig, type EffortUnit } from './effort'

export interface ColumnResult {
  /** True when at least one cell carried an effort unit. */
  readonly effort: boolean
  /** Output unit for an effort column, else null (plain numbers). */
  readonly unit: EffortUnit | null
  /** Cells included in the aggregate. */
  readonly count: number
  readonly sum: number
  readonly avg: number
  /** Non-empty cells that were skipped (non-numeric, or unitless in an effort column). */
  readonly excluded: number
}

/**
 * Aggregates one column's cells. Empty cells are ignored entirely. If any cell
 * has an effort unit the column is treated as effort: unit-bearing cells are
 * converted to the coarsest unit present and summed, while unitless numbers are
 * excluded (and reported) rather than guessed at. Returns null when no cell can
 * be summed.
 */
export function aggregateColumn(cells: readonly string[], cfg: EffortConfig): ColumnResult | null {
  const nonEmpty = cells.filter((c) => c.trim() !== '')
  const parsed = nonEmpty.map((c) => parseCell(c))
  const effort = parsed.some((p) => p?.unit != null)

  const included: CellValue[] = []
  let excluded = 0
  for (const p of parsed) {
    if (p === null) {
      excluded += 1
    } else if (effort && p.unit === null) {
      excluded += 1
    } else {
      included.push(p)
    }
  }
  if (included.length === 0) return null

  if (!effort) {
    const sum = included.reduce((total, c) => total + c.value, 0)
    return { effort: false, unit: null, count: included.length, sum, avg: sum / included.length, excluded }
  }

  const unit = largestUnit(included.map((c) => c.unit as EffortUnit))
  const totalHours = included.reduce((total, c) => total + toHours(c, cfg), 0)
  const sum = fromHours(totalHours, unit, cfg)
  return { effort: true, unit, count: included.length, sum, avg: sum / included.length, excluded }
}
