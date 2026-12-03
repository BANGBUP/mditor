import { afterEach, describe, expect, it } from 'vitest'
import { loadEffortConfig, saveEffortConfig } from '../../../src/table/config'
import { DEFAULT_EFFORT } from '../../../src/table/effort'

afterEach(() => localStorage.clear())

describe('effort config store', () => {
  it('returns the default when nothing is stored', () => {
    expect(loadEffortConfig()).toEqual(DEFAULT_EFFORT)
  })

  it('round-trips a saved config', () => {
    saveEffortConfig({ hoursPerDay: 8, daysPerMonth: 22 })
    expect(loadEffortConfig()).toEqual({ hoursPerDay: 8, daysPerMonth: 22 })
  })

  it('falls back to the default on a corrupt value', () => {
    localStorage.setItem('mditor.effort', '{not json')
    expect(loadEffortConfig()).toEqual(DEFAULT_EFFORT)
  })

  it('rejects non-positive numbers', () => {
    localStorage.setItem('mditor.effort', JSON.stringify({ hoursPerDay: 0, daysPerMonth: 20 }))
    expect(loadEffortConfig()).toEqual(DEFAULT_EFFORT)
  })
})
