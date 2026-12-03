import { z } from 'zod'
import { DEFAULT_EFFORT, type EffortConfig } from './effort'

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
