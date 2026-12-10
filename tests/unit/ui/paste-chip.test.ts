import { afterEach, describe, expect, it, vi } from 'vitest'
import { showPasteChip } from '../../../src/ui/paste-chip'

const chip = () => document.querySelector<HTMLButtonElement>('.paste-chip')

afterEach(() => {
  vi.useRealTimers()
  document.body.replaceChildren()
})

describe('showPasteChip', () => {
  it('runs the action once on click and goes away', () => {
    const action = vi.fn()
    showPasteChip({ x: 10, y: 10 }, '바꾸기', action)
    chip()!.click()
    expect(action).toHaveBeenCalledTimes(1)
    expect(chip()).toBeNull()
  })

  it('stays for a modifier key but goes away when typing', () => {
    showPasteChip({ x: 10, y: 10 }, '바꾸기', () => {})
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Control' }))
    expect(chip()).not.toBeNull()
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'a' }))
    expect(chip()).toBeNull()
  })

  it('goes away on a click elsewhere, after a while, or when dismissed', () => {
    vi.useFakeTimers()
    showPasteChip({ x: 10, y: 10 }, 'a', () => {})
    document.body.dispatchEvent(new MouseEvent('mousedown', { bubbles: true }))
    expect(chip()).toBeNull()

    showPasteChip({ x: 10, y: 10 }, 'b', () => {})
    vi.advanceTimersByTime(10_000)
    expect(chip()).toBeNull()

    const dismiss = showPasteChip({ x: 10, y: 10 }, 'c', () => {})
    dismiss()
    dismiss()
    expect(chip()).toBeNull()
  })
})
