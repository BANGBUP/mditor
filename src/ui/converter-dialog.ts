import { loadEffortConfig } from '../table/config'
import { fromHours, toHours, type EffortUnit } from '../table/effort'
import { formatNumber } from '../table/format'
import { h } from './dom'
import { t } from '../i18n'

const UNITS: readonly EffortUnit[] = ['h', 'd', 'm']

export interface Converter {
  readonly element: HTMLDialogElement
  open(): void
}

/**
 * Standalone 공수 unit converter: enter a value and unit, see the equivalent in
 * all three units using the configured ratios. Self-contained (owns its dialog).
 */
export function createConverter(): Converter {
  const amount = h('input', { type: 'number', step: 'any', value: '1', class: 'effort-input conv-amount' }) as HTMLInputElement
  const unit = h('select', { class: 'conv-unit' }, ...UNITS.map((u) => h('option', { value: u }, t().converter.units[u]))) as HTMLSelectElement
  const out = h('div', { class: 'conv-out' })

  const recompute = (): void => {
    const cfg = loadEffortConfig()
    const value = Number(amount.value)
    if (!Number.isFinite(value)) {
      out.replaceChildren(h('p', { class: 'muted' }, t().converter.enterNumber))
      return
    }
    const hours = toHours({ value, unit: unit.value as EffortUnit }, cfg)
    out.replaceChildren(
      ...UNITS.map((u) =>
        h('div', { class: 'conv-row' }, h('span', { class: 'conv-eq' }, `= ${formatNumber(fromHours(hours, u, cfg))}`), h('span', { class: 'conv-u' }, `M/${u.toUpperCase()}`)),
      ),
      h('p', { class: 'muted' }, t().converter.basis(formatNumber(cfg.hoursPerDay), formatNumber(cfg.daysPerMonth))),
    )
  }
  amount.addEventListener('input', recompute)
  unit.addEventListener('change', recompute)

  const dialog = h('dialog', { id: 'converter', class: 'converter' },
    h('h2', {}, t().converter.title),
    h('div', { class: 'row' }, amount, unit),
    out,
    h('div', { class: 'row end' }, h('button', { type: 'button', class: 'bar-btn primary', onclick: () => dialog.close() }, t().common.close)),
  ) as HTMLDialogElement
  document.body.append(dialog)

  return {
    element: dialog,
    open() {
      recompute()
      dialog.showModal()
    },
  }
}
