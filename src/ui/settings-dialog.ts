import { h } from './dom'
import type { AssociationStatus, DataLocation, Settings } from '../ipc/schemas'
import { loadEffortConfig, loadSumKinds, saveEffortConfig, saveSumKinds } from '../table/config'
import { SUMMARY_KINDS, summaryLabel, type SummaryKind } from '../table/compute'
import { t } from '../i18n'

/** Checkboxes for what the ∑ 합계 button computes; at least one stays on. */
function sumKindsFieldset(onError: (message: string) => void): HTMLElement {
  const boxes = new Map<SummaryKind, HTMLInputElement>()
  const save = (changed: HTMLInputElement): void => {
    const chosen = SUMMARY_KINDS.filter((kind) => boxes.get(kind)?.checked)
    if (chosen.length === 0) {
      changed.checked = true
      return
    }
    try {
      saveSumKinds(chosen)
    } catch {
      changed.checked = !changed.checked
      onError(t().settings.saveFailed)
    }
  }
  const enabled = new Set(loadSumKinds())
  const labels = SUMMARY_KINDS.map((kind) => {
    const box = h('input', { type: 'checkbox', ...(enabled.has(kind) ? { checked: true } : {}) }) as HTMLInputElement
    box.addEventListener('change', () => save(box))
    boxes.set(kind, box)
    return h('label', {}, box, ` ${summaryLabel(kind)}`)
  })
  return h('fieldset', {},
    h('legend', {}, t().settings.sumLegend),
    ...labels,
    h('p', { class: 'muted' }, t().settings.sumHint),
  )
}

export interface SettingsDeps {
  readonly getSettings: () => Settings
  readonly saveSettings: (s: Settings) => Promise<void>
  readonly location: () => DataLocation | null
  readonly fileAssociation: boolean
  readonly associationStatus: () => Promise<AssociationStatus>
  readonly register: () => Promise<void>
  readonly unregister: () => Promise<void>
  readonly onError: (message: string) => void
}

export async function openSettingsDialog(dialog: HTMLDialogElement, deps: SettingsDeps): Promise<void> {
  const text = t().settings
  const settings = deps.getSettings()
  const status = h('p', { class: 'muted' }, text.checking)
  const refreshStatus = async () => {
    try {
      status.textContent = text.association[await deps.associationStatus()]
    } catch (e) {
      status.textContent = text.checkFailed
      deps.onError(String(e))
    }
  }
  const update = (patch: Partial<Settings>) => {
    deps.saveSettings({ ...deps.getSettings(), ...patch }).catch((e) => deps.onError(String(e)))
  }
  const run = (task: () => Promise<void>) => () => {
    task().then(refreshStatus).catch((e) => deps.onError(String(e)))
  }
  const location = deps.location()

  const effortNumber = (key: 'hoursPerDay' | 'daysPerMonth'): HTMLInputElement => {
    const input = h('input', {
      type: 'number',
      min: '1',
      step: '0.5',
      value: String(loadEffortConfig()[key]),
      class: 'effort-input',
    }) as HTMLInputElement
    input.addEventListener('change', () => {
      const n = Number(input.value)
      if (Number.isFinite(n) && n >= 1) saveEffortConfig({ ...loadEffortConfig(), [key]: n })
      else input.value = String(loadEffortConfig()[key])
    })
    return input
  }
  const effortFieldset = h('fieldset', {},
    h('legend', {}, text.effortLegend),
    h('label', {}, text.perDay, effortNumber('hoursPerDay'), ' M/H'),
    h('label', {}, text.perMonth, effortNumber('daysPerMonth'), ' M/D'),
    h('p', { class: 'muted' }, text.effortHint),
  )
  const sumFieldset = sumKindsFieldset(deps.onError)

  const associationFieldset = deps.fileAssociation
    ? h('fieldset', {},
        h('legend', {}, text.associationLegend),
        status,
        h('div', { class: 'row' },
          h('button', { type: 'button', class: 'bar-btn', onclick: run(deps.register) }, text.register),
          h('button', { type: 'button', class: 'bar-btn', onclick: run(deps.unregister) }, text.unregister),
        ),
        h('p', { class: 'muted' }, text.associationHint),
      )
    : null

  const children: (HTMLElement | null)[] = [
    h('h2', {}, text.title),
    h('fieldset', {},
      h('legend', {}, text.theme),
      h('label', {}, h('input', { type: 'radio', name: 'theme', ...(settings.theme === 'light' ? { checked: true } : {}), onchange: () => update({ theme: 'light' }) }), ` ${text.light}`),
      h('label', {}, h('input', { type: 'radio', name: 'theme', ...(settings.theme === 'dark' ? { checked: true } : {}), onchange: () => update({ theme: 'dark' }) }), ` ${text.dark}`),
    ),
    h('fieldset', {},
      h('legend', {}, text.images),
      h('label', {},
        h('input', {
          type: 'checkbox',
          ...(settings.remoteImages ? { checked: true } : {}),
          onchange: (e: Event) => update({ remoteImages: (e.target as HTMLInputElement).checked }),
        }),
        ` ${text.remoteImages}`,
      ),
    ),
    sumFieldset,
    effortFieldset,
    associationFieldset,
    h('fieldset', {},
      h('legend', {}, text.dataLocation),
      h('p', { class: 'muted' }, location ? `${location.portable ? text.portable : text.nonPortable}: ${location.dir}` : t().common.unknown),
    ),
    h('div', { class: 'row end' }, h('button', { type: 'button', class: 'bar-btn primary', onclick: () => dialog.close() }, t().common.close)),
  ]

  dialog.replaceChildren(...children.filter((x): x is HTMLElement => x !== null))
  dialog.showModal()
  if (deps.fileAssociation) await refreshStatus()
}
