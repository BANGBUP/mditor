import { describe, expect, it } from 'vitest'
import { applyTooltips } from '../../../src/editor/tooltips'

function topBar(count: number): HTMLElement {
  const root = document.createElement('div')
  const inner = document.createElement('div')
  inner.className = 'top-bar-inner'
  for (let i = 0; i < count; i += 1) {
    const b = document.createElement('button')
    b.className = 'top-bar-item'
    inner.append(b)
  }
  root.append(inner)
  return root
}

describe('applyTooltips', () => {
  it('labels the 14 top-bar buttons in order', () => {
    const root = topBar(14)
    applyTooltips(root)
    const items = root.querySelectorAll('.top-bar-item')
    expect(items[0].getAttribute('title')).toBe('굵게 (Ctrl+B)')
    expect(items[9].getAttribute('title')).toBe('표')
    expect(items[13].getAttribute('title')).toBe('구분선')
  })

  it('does not mislabel when the button count differs', () => {
    const root = topBar(10)
    applyTooltips(root)
    expect(root.querySelector('.top-bar-item')?.getAttribute('title')).toBeNull()
  })

  it('labels the selection toolbar by its aria-label', () => {
    const root = document.createElement('div')
    const bar = document.createElement('div')
    bar.className = 'milkdown-toolbar'
    const bold = document.createElement('button')
    bold.className = 'toolbar-item'
    bold.setAttribute('aria-label', 'Bold')
    bar.append(bold)
    root.append(bar)
    applyTooltips(root)
    expect(bold.getAttribute('title')).toBe('굵게 (Ctrl+B)')
  })

  it('is idempotent', () => {
    const root = topBar(14)
    applyTooltips(root)
    applyTooltips(root)
    expect(root.querySelectorAll('.top-bar-item')[0].getAttribute('title')).toBe('굵게 (Ctrl+B)')
  })
})
