import type { EffortUnit } from './effort'

/** Rounds to at most two decimals, trims trailing zeros, and groups thousands. */
export function formatNumber(n: number): string {
  // Guard non-finite and overflow (|n| >= 1e21): toFixed then drops the decimal
  // point, which would otherwise crash on the undefined fraction part.
  if (!Number.isFinite(n)) return '—'
  const rounded = Math.round((n + Number.EPSILON) * 100) / 100
  const [intPart, fracPart = ''] = Math.abs(rounded).toFixed(2).split('.')
  const grouped = intPart.replace(/\B(?=(\d{3})+(?!\d))/g, ',')
  const trimmedFrac = fracPart.replace(/0+$/, '')
  const body = trimmedFrac ? `${grouped}.${trimmedFrac}` : grouped
  return rounded < 0 ? `-${body}` : body
}

/** A number with its effort unit in the uppercase form used in tables
 *  (`7M/D`), or the bare number when plain. */
export function formatValue(value: number, unit: EffortUnit | null): string {
  const text = formatNumber(value)
  return unit ? `${text}M/${unit.toUpperCase()}` : text
}
