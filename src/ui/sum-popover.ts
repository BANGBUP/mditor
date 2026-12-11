import type { PreviewColumn } from '../editor/table/outcome'
import { h } from './dom'
import { t } from '../i18n'
import { SUMMARY_KINDS, summaryLabel } from '../table/compute'

export interface SumPopover {
  readonly element: HTMLElement
  show(column: PreviewColumn): void
  close(): void
}

/**
 * Popover shown when "표 합계" runs with a plain cursor. It previews the current
 * column's 합계/평균/개수 (read-only) and offers a button that writes the
 * summary rows for the whole table — the reliable way to append, since Crepe
 * does not expose a cell-range selection.
 */
export function createSumPopover(onAppend: () => void): SumPopover {
  const title = h('span', { class: 'sum-head-name' }, '')
  const rows = h('div', { class: 'sum-rows' })
  const appendBtn = h(
    'button',
    { type: 'button', class: 'sum-append', onclick: () => { instance.close(); onAppend() } },
    t().table.popover.append,
  )
  const panel = h(
    'div',
    { class: 'sum-popover', role: 'dialog', 'aria-label': t().table.popover.ariaLabel },
    h('div', { class: 'sum-head' }, title, h('button', { type: 'button', class: 'sum-close', title: t().common.closeEsc, onclick: () => instance.close() }, '✕')),
    rows,
    appendBtn,
  )

  const onDocKeydown = (event: KeyboardEvent): void => {
    if (event.key !== 'Escape') return
    event.preventDefault()
    instance.close()
  }
  const onDocMousedown = (event: MouseEvent): void => {
    const target = event.target as Node | null
    if (target && !panel.contains(target)) instance.close()
  }

  let open = false
  const row = (label: string, value: string): HTMLElement =>
    h('div', { class: 'sum-row' }, h('span', { class: 'sum-label' }, label), h('span', { class: 'sum-value' }, value))

  const instance: SumPopover = {
    element: panel,
    show(column) {
      title.textContent = t().table.popover.column(column.header)
      rows.replaceChildren(...SUMMARY_KINDS.map((kind) => row(summaryLabel(kind), column[kind])))
      if (!open) {
        open = true
        panel.classList.add('visible')
        document.addEventListener('keydown', onDocKeydown, true)
        document.addEventListener('mousedown', onDocMousedown, true)
      }
    },
    close() {
      if (!open) return
      open = false
      panel.classList.remove('visible')
      document.removeEventListener('keydown', onDocKeydown, true)
      document.removeEventListener('mousedown', onDocMousedown, true)
    },
  }
  return instance
}
