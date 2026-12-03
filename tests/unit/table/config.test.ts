import { afterEach, describe, expect, it } from 'vitest'
import { loadEffortConfig, loadSumKinds, saveEffortConfig, saveSumKinds } from '../../../src/table/config'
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

describe('summary kinds store', () => {
  it('defaults to 합계 only', () => {
    expect(loadSumKinds()).toEqual(['sum'])
  })

  it('round-trips and returns kinds in canonical order', () => {
    saveSumKinds(['count', 'sum'])
    expect(loadSumKinds()).toEqual(['sum', 'count'])
  })

  it('refuses to save an empty selection', () => {
    expect(() => saveSumKinds([])).toThrow()
  })

  it('falls back to the default on unknown or empty stored values', () => {
    localStorage.setItem('mditor.sumKinds', JSON.stringify(['median']))
    expect(loadSumKinds()).toEqual(['sum'])
    localStorage.setItem('mditor.sumKinds', '[]')
    expect(loadSumKinds()).toEqual(['sum'])
  })
})
