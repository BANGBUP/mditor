import { describe, expect, it } from 'vitest'
import { createSymbolPalette } from '../../../src/ui/symbol-palette'

describe('createSymbolPalette', () => {
  it('inserts the clicked character via onPick', () => {
    const picks: string[] = []
    const palette = createSymbolPalette((c) => picks.push(c))
    document.body.append(palette.element)
    const check = [...palette.element.querySelectorAll('button.symbol-cell')].find((b) => b.textContent === '☑')
    ;(check as HTMLButtonElement).click()
    expect(picks).toEqual(['☑'])
    palette.element.remove()
  })

  it('opens, toggles and closes', () => {
    const palette = createSymbolPalette(() => {})
    document.body.append(palette.element)
    expect(palette.isOpen).toBe(false)
    palette.open()
    expect(palette.isOpen).toBe(true)
    expect(palette.element.classList.contains('visible')).toBe(true)
    palette.toggle()
    expect(palette.isOpen).toBe(false)
    palette.element.remove()
  })

  it('closes on Escape', () => {
    const palette = createSymbolPalette(() => {})
    document.body.append(palette.element)
    palette.open()
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }))
    expect(palette.isOpen).toBe(false)
    palette.element.remove()
  })

  it('keeps the editor focused by preventing mousedown default', () => {
    const palette = createSymbolPalette(() => {})
    document.body.append(palette.element)
    const cell = palette.element.querySelector('button.symbol-cell') as HTMLButtonElement
    const event = new MouseEvent('mousedown', { bubbles: true, cancelable: true })
    cell.dispatchEvent(event)
    expect(event.defaultPrevented).toBe(true)
    palette.element.remove()
  })
})
