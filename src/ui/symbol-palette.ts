import { h } from './dom'
import { SYMBOL_GROUPS, symbolGroupName } from './symbols'
import { t } from '../i18n'

export interface SymbolPalette {
  readonly element: HTMLElement
  open(): void
  close(): void
  toggle(): void
  readonly isOpen: boolean
}

/**
 * A popup that inserts a chosen special character at the editor's cursor.
 * Buttons keep the editor focused (mousedown is prevented) so the symbol lands
 * where the caret was — inside a table cell, for instance. Stays open for
 * several picks; closes on Esc, the ✕ button, or a click outside.
 */
export function createSymbolPalette(onPick: (char: string) => void): SymbolPalette {
  let open = false

  const charButton = (char: string): HTMLButtonElement => {
    const btn = h('button', { type: 'button', class: 'symbol-cell', title: char }, char)
    // Prevent the mousedown from blurring the editor / moving its selection.
    btn.addEventListener('mousedown', (event) => event.preventDefault())
    btn.addEventListener('click', () => onPick(char))
    return btn
  }

  const groups = SYMBOL_GROUPS.map((group) =>
    h('div', { class: 'symbol-group' }, h('div', { class: 'symbol-group-name' }, symbolGroupName(group.id)), h('div', { class: 'symbol-grid' }, ...group.chars.map(charButton))),
  )

  const panel = h(
    'div',
    { class: 'symbol-palette', role: 'dialog', 'aria-label': t().symbols.title },
    h('div', { class: 'symbol-head' }, h('span', {}, t().symbols.title), h('button', { type: 'button', class: 'symbol-close', title: t().common.closeEsc, onclick: () => instance.close() }, '✕')),
    ...groups,
  )

  const onDocKeydown = (event: KeyboardEvent): void => {
    if (event.key !== 'Escape') return
    event.preventDefault()
    event.stopPropagation()
    instance.close()
  }
  const onDocMousedown = (event: MouseEvent): void => {
    const target = event.target as Node | null
    if (target && !panel.contains(target) && !(target instanceof HTMLElement && target.closest('#btn-symbols'))) {
      instance.close()
    }
  }

  const instance: SymbolPalette = {
    element: panel,
    get isOpen() {
      return open
    },
    open() {
      if (open) return
      open = true
      panel.classList.add('visible')
      document.addEventListener('keydown', onDocKeydown, true)
      document.addEventListener('mousedown', onDocMousedown, true)
    },
    close() {
      if (!open) return
      open = false
      panel.classList.remove('visible')
      document.removeEventListener('keydown', onDocKeydown, true)
      document.removeEventListener('mousedown', onDocMousedown, true)
    },
    toggle() {
      if (open) instance.close()
      else instance.open()
    },
  }
  return instance
}
