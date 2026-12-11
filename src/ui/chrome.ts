import { h } from './dom'
import type { DocState } from '../state/document'
import { isDirty } from '../state/document'
import type { DataLocation } from '../ipc/schemas'
import { APP_VERSION, versionLabel } from '../version'
import { t } from '../i18n'

export interface AppBarActions {
  readonly newWindow: () => void
  readonly open: () => void
  readonly save: () => void
  readonly saveAs: () => void
  readonly toggleMode: () => void
  readonly settings: () => void
  readonly symbols: () => void
  readonly tableSum: () => void
  readonly convert: () => void
}

function button(label: string, title: string, onClick: () => void, id?: string, keepFocus = false): HTMLButtonElement {
  const btn = h('button', { type: 'button', title, class: 'bar-btn', ...(id ? { id } : {}), onclick: () => onClick() }, label)
  // Keep the editor's selection (e.g. a selected cell range) alive across the click.
  if (keepFocus) btn.addEventListener('mousedown', (event) => event.preventDefault())
  return btn
}

export function renderAppBar(container: HTMLElement, actions: AppBarActions): void {
  const text = t().appBar
  container.replaceChildren(
    button(text.newWindow, text.newWindowTitle, actions.newWindow),
    button(text.open, text.openTitle, actions.open),
    button(text.save, text.saveTitle, actions.save, 'btn-save'),
    button(text.saveAs, text.saveAsTitle, actions.saveAs),
    h('span', { class: 'bar-spacer' }),
    h('span', { id: 'page-nav', class: 'page-nav', hidden: true }),
    h('span', { class: 'bar-spacer' }),
    button(text.sum, text.sumTitle, actions.tableSum, 'btn-sum', true),
    button(text.convert, text.convertTitle, actions.convert, 'btn-convert'),
    button(text.symbols, text.symbolsTitle, actions.symbols, 'btn-symbols'),
    button(text.source, text.modeTitle, actions.toggleMode, 'btn-mode'),
    button(text.settings, text.settingsTitle, actions.settings),
  )
}

export function updateAppBar(container: HTMLElement, doc: DocState): void {
  const mode = container.querySelector<HTMLButtonElement>('#btn-mode')
  if (mode) mode.textContent = doc.mode === 'source' ? t().appBar.wysiwyg : t().appBar.source
  container.querySelector('#btn-save')?.classList.toggle('dirty', isDirty(doc))
}

const ENCODING_LABEL: Readonly<Record<string, string>> = {
  'utf-8': 'UTF-8',
  'utf-16le': 'UTF-16 LE',
  'utf-16be': 'UTF-16 BE',
  'euc-kr': 'EUC-KR (CP949)',
}

export function renderStatusBar(container: HTMLElement, doc: DocState, location: DataLocation | null): void {
  const text = t().status
  const items = [
    h('span', { class: 'status-path', title: doc.path ?? '' }, doc.path ?? text.unsaved),
    h('span', { class: 'bar-spacer' }),
    doc.disk === 'deleted' && h('span', { class: 'status-warn' }, text.notOnDisk),
    h('span', {}, doc.mode === 'source' ? text.sourceMode : 'WYSIWYG'),
    h('span', {}, `${ENCODING_LABEL[doc.format.encoding]}${doc.format.bom ? ' BOM' : ''}`),
    h('span', {}, doc.format.eol.toUpperCase()),
    location && !location.portable && h('span', { class: 'status-warn', title: location.dir }, text.nonPortable),
    h('span', { class: 'status-version', title: text.build(versionLabel()) }, `v${APP_VERSION}`),
  ]
  container.replaceChildren(...items.filter((x): x is HTMLSpanElement => Boolean(x)))
}

export interface BannerAction {
  readonly label: string
  readonly run: () => void
}

export function showBanner(container: HTMLElement, message: string, actions: readonly BannerAction[]): void {
  container.replaceChildren(
    h('span', { class: 'banner-text' }, message),
    ...actions.map((a) => h('button', { type: 'button', class: 'bar-btn', onclick: () => a.run() }, a.label)),
  )
  container.hidden = false
}

export function hideBanner(container: HTMLElement): void {
  container.hidden = true
  container.replaceChildren()
}

let toastTimer: number | undefined
export function toast(container: HTMLElement, message: string, kind: 'info' | 'error' = 'info'): void {
  container.textContent = message
  container.className = `toast ${kind}`
  container.hidden = false
  window.clearTimeout(toastTimer)
  toastTimer = window.setTimeout(() => {
    container.hidden = true
  }, kind === 'error' ? 6000 : 2500)
}
