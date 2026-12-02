import { describe, expect, it, vi } from 'vitest'
import { commandFor, installKeymap, type KeyCommands } from '../../../src/app/keymap'

const key = (k: string, mods: Partial<Record<'ctrlKey' | 'shiftKey' | 'altKey' | 'metaKey', boolean>> = {}) => ({
  key: k,
  ctrlKey: false,
  shiftKey: false,
  altKey: false,
  metaKey: false,
  ...mods,
})

describe('commandFor', () => {
  it('maps shortcuts', () => {
    expect(commandFor(key('s', { ctrlKey: true }))).toBe('save')
    expect(commandFor(key('S', { ctrlKey: true, shiftKey: true }))).toBe('saveAs')
    expect(commandFor(key('o', { ctrlKey: true }))).toBe('open')
    expect(commandFor(key('n', { metaKey: true }))).toBe('newWindow')
    expect(commandFor(key('/', { ctrlKey: true }))).toBe('toggleMode')
    expect(commandFor(key(',', { ctrlKey: true }))).toBe('settings')
    expect(commandFor(key('w', { ctrlKey: true }))).toBe('closeWindow')
    expect(commandFor(key('PageDown', { ctrlKey: true }))).toBe('nextPage')
    expect(commandFor(key('PageUp', { ctrlKey: true }))).toBe('prevPage')
  })

  it('leaves editor shortcuts alone', () => {
    expect(commandFor(key('b', { ctrlKey: true }))).toBeNull()
    expect(commandFor(key('s'))).toBeNull()
    expect(commandFor(key('s', { ctrlKey: true, altKey: true }))).toBeNull()
    expect(commandFor(key('o', { ctrlKey: true, shiftKey: true }))).toBeNull()
  })
})

describe('installKeymap', () => {
  it('runs the command and stops the event', () => {
    const commands = Object.fromEntries(
      ['newWindow', 'open', 'save', 'saveAs', 'toggleMode', 'settings', 'closeWindow', 'nextPage', 'prevPage'].map((n) => [n, vi.fn()]),
    ) as unknown as KeyCommands
    installKeymap(commands)
    const event = new KeyboardEvent('keydown', { key: 's', ctrlKey: true, cancelable: true })
    window.dispatchEvent(event)
    expect(commands.save).toHaveBeenCalledOnce()
    expect(event.defaultPrevented).toBe(true)
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'x', ctrlKey: true }))
    expect(commands.open).not.toHaveBeenCalled()
  })
})
