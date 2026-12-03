import {
  dominantUnit,
  fromHours,
  largestUnit,
  parseCell,
  toHours,
  type CellValue,
  type EffortConfig,
  type EffortUnit,
} from './effort'

export interface ColumnResult {
  /** True when at least one cell carried an effort unit. */
  readonly effort: boolean
  /** Output unit for an effort column, else null (plain numbers). */
  readonly unit: EffortUnit | null
  /** Cells included in the aggregate. */
  readonly count: number
  readonly sum: number
  readonly avg: number
  /** Non-empty cells that were skipped because they are not numbers. */
  readonly excluded: number
  /** Unitless numbers in an effort column that were read as the column's unit. */
  readonly inferred: number
}

/**
 * Aggregates one column's cells. Empty cells are ignored entirely. If any cell
 * has an effort unit the column is treated as effort: a unitless number is read
 * as the column's most common unit (a bare "3" among M/D cells is 3 M/D), every
 * cell is converted to the coarsest unit present and summed. Non-numeric cells
 * are excluded and reported. Returns null when no cell can be summed.
 */
export function aggregateColumn(cells: readonly string[], cfg: EffortConfig): ColumnResult | null {
  const parsed = cells.filter((c) => c.trim() !== '').map((c) => parseCell(c))
  const numbers = parsed.filter((p): p is CellValue => p !== null)
  const excluded = parsed.length - numbers.length
  if (numbers.length === 0) return null

  const units = numbers.flatMap((c) => (c.unit ? [c.unit] : []))
  if (units.length === 0) {
    const sum = numbers.reduce((total, c) => total + c.value, 0)
    return { effort: false, unit: null, count: numbers.length, sum, avg: sum / numbers.length, excluded, inferred: 0 }
  }

  const assumed = dominantUnit(units)
  const included = numbers.map((c) => (c.unit ? c : { value: c.value, unit: assumed }))
  const inferred = numbers.length - units.length

  const unit = largestUnit(included.map((c) => c.unit as EffortUnit))
  const totalHours = included.reduce((total, c) => total + toHours(c, cfg), 0)
  const sum = fromHours(totalHours, unit, cfg)
  return { effort: true, unit, count: included.length, sum, avg: sum / included.length, excluded, inferred }
}
