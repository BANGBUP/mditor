import { z } from 'zod'
import { DEFAULT_EFFORT, type EffortConfig } from './effort'
import { SUMMARY_KINDS, type SummaryKind } from './compute'

const KEY = 'mditor.effort'

const schema = z.object({
  hoursPerDay: z.number().positive().finite(),
  daysPerMonth: z.number().positive().finite(),
})

/**
 * The effort conversion ratios live in localStorage, separate from the Rust-backed
 * app settings, so the same store works on native and web without an IPC change.
 */
export function loadEffortConfig(): EffortConfig {
  try {
    const raw = localStorage.getItem(KEY)
    return raw ? schema.parse(JSON.parse(raw)) : DEFAULT_EFFORT
  } catch {
    return DEFAULT_EFFORT
  }
}

export function saveEffortConfig(config: EffortConfig): void {
  localStorage.setItem(KEY, JSON.stringify(schema.parse(config)))
}

const KINDS_KEY = 'mditor.sumKinds'
const kindsSchema = z.array(z.enum(['sum', 'avg', 'count'])).min(1)

/** What the ∑ 합계 button computes; 합계 only by default. */
export const DEFAULT_SUM_KINDS: readonly SummaryKind[] = ['sum']

/** The enabled summary kinds, in canonical order (합계 → 평균 → 개수). */
export function loadSumKinds(): readonly SummaryKind[] {
  try {
    const raw = localStorage.getItem(KINDS_KEY)
    if (!raw) return DEFAULT_SUM_KINDS
    const chosen = new Set(kindsSchema.parse(JSON.parse(raw)))
    return SUMMARY_KINDS.filter((kind) => chosen.has(kind))
  } catch {
    return DEFAULT_SUM_KINDS
  }
}

/** Saves the enabled kinds; at least one must stay on. */
export function saveSumKinds(kinds: readonly SummaryKind[]): void {
  localStorage.setItem(KINDS_KEY, JSON.stringify(kindsSchema.parse([...kinds])))
}
