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
// A number (optional sign, thousands commas, decimals) then an optional effort
// unit. The unit tolerates common typos: `M/D`, `MD` (slash dropped) and `/MD`
// (slash misplaced, e.g. "1/MD") all read as m/d. Without any slash only MD/MH
// are accepted — a bare "mm" is far more often millimetres than man-months.
// Every `\s*` is followed by a required literal, so no two whitespace runs are
// adjacent and matching stays linear on hostile cell content.
const CELL =
  /^\s*(-?(?:\d{1,3}(?:,\d{3})+(?:\.\d+)?|\d+(?:\.\d+)?|\.\d+))(?:\s*(?:\/\s*m\s*(?:\/\s*)?([hdm])|m\s*(?:\/\s*([hdm])|([hd]))))?\s*$/i

/** Parses one table cell into a number and optional effort unit, or null if the
 *  whole cell is not a bare number (with optional unit). Deliberately strict so
 *  prose like "약 3" or "3시간" is left out of sums instead of guessed at. */
export function parseCell(text: string): CellValue | null {
  const match = CELL.exec(text)
  if (!match) return null
  const value = Number(match[1].replace(/,/g, ''))
  if (!Number.isFinite(value)) return null
  const letter = match[2] ?? match[3] ?? match[4]
  const unit = letter ? UNIT_OF[letter.toLowerCase()] : null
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

/** The most frequent unit (ties go to the coarser one): what a unitless number
 *  in an effort column is assumed to mean, e.g. a bare "3" among M/D cells. */
export function dominantUnit(units: readonly EffortUnit[]): EffortUnit {
  const counts = new Map<EffortUnit, number>()
  for (const u of units) counts.set(u, (counts.get(u) ?? 0) + 1)
  return [...counts.entries()].reduce((best, entry) =>
    entry[1] > best[1] || (entry[1] === best[1] && RANK[entry[0]] > RANK[best[0]]) ? entry : best,
  )[0]
}
