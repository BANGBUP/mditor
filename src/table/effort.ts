/** Man-hour (공수) units: hour, day, month. */
export type EffortUnit = 'h' | 'd' | 'm'

export interface EffortConfig {
  readonly hoursPerDay: number
  readonly daysPerMonth: number
}

export const DEFAULT_EFFORT: EffortConfig = { hoursPerDay: 8, daysPerMonth: 20 }

export interface CellValue {
  readonly value: number
  /** null means a plain number with no effort unit. */
  readonly unit: EffortUnit | null
}

const UNIT_OF: Readonly<Record<string, EffortUnit>> = { h: 'h', d: 'd', m: 'm' }
// A number (optional sign, thousands commas, decimals) then an optional m/h·m/d·m/m.
// Written without ambiguous/adjacent quantifiers so matching stays linear (no
// quadratic backtracking on hostile cell content).
const CELL = /^\s*(-?(?:\d{1,3}(?:,\d{3})+(?:\.\d+)?|\d+(?:\.\d+)?|\.\d+))(?:\s*m\/([hdm]))?\s*$/i

/** Parses one table cell into a number and optional effort unit, or null if the
 *  whole cell is not a bare number (with optional unit). Deliberately strict so
 *  prose like "약 3" or "3시간" is left out of sums instead of guessed at. */
export function parseCell(text: string): CellValue | null {
  const match = CELL.exec(text)
  if (!match) return null
  const value = Number(match[1].replace(/,/g, ''))
  if (!Number.isFinite(value)) return null
  const unit = match[2] ? UNIT_OF[match[2].toLowerCase()] : null
  return { value, unit }
}

export function toHours(cell: CellValue, cfg: EffortConfig): number {
  switch (cell.unit) {
    case 'd':
      return cell.value * cfg.hoursPerDay
    case 'm':
      return cell.value * cfg.hoursPerDay * cfg.daysPerMonth
    default:
      return cell.value
  }
}

export function fromHours(hours: number, unit: EffortUnit, cfg: EffortConfig): number {
  switch (unit) {
    case 'd':
      return hours / cfg.hoursPerDay
    case 'm':
      return hours / (cfg.hoursPerDay * cfg.daysPerMonth)
    default:
      return hours
  }
}

const RANK: Readonly<Record<EffortUnit, number>> = { h: 0, d: 1, m: 2 }

/** The coarsest unit present, used as the output unit for a mixed column. */
export function largestUnit(units: readonly EffortUnit[]): EffortUnit {
  return units.reduce((best, u) => (RANK[u] > RANK[best] ? u : best))
}
