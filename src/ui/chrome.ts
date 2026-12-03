import { h } from './dom'
import type { DocState } from '../state/document'
import { isDirty } from '../state/document'
import type { DataLocation } from '../ipc/schemas'
import { APP_VERSION, versionLabel } from '../version'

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
  container.replaceChildren(
    button('새 창', '새 창 (Ctrl+N)', actions.newWindow),
    button('열기', '열기 (Ctrl+O)', actions.open),
    button('저장', '저장 (Ctrl+S)', actions.save, 'btn-save'),
    button('다른 이름으로', '다른 이름으로 저장 (Ctrl+Shift+S)', actions.saveAs),
    h('span', { class: 'bar-spacer' }),
    h('span', { id: 'page-nav', class: 'page-nav', hidden: true }),
    h('span', { class: 'bar-spacer' }),
    button('∑ 합계', '표 계산 (설정에서 고른 합계·평균·개수). 셀을 드래그=선택 범위 아래에 / 빈 셀=그 칸에 / 그 외=미리보기. 표에서 우클릭하면 항목 선택. M/H·M/D·M/M 환산', actions.tableSum, 'btn-sum', true),
    button('⇄ 환산', '단위 환산기 (m/h·m/d·m/m)', actions.convert, 'btn-convert'),
    button('Ω 기호', '특수문자 넣기 (구성도·체크박스·화살표 등)', actions.symbols, 'btn-symbols'),
    button('원문 보기', 'WYSIWYG / 마크다운 원문 전환 (Ctrl+/)', actions.toggleMode, 'btn-mode'),
    button('설정', '설정 (Ctrl+,)', actions.settings),
  )
}

export function updateAppBar(container: HTMLElement, doc: DocState): void {
  const mode = container.querySelector<HTMLButtonElement>('#btn-mode')
  if (mode) mode.textContent = doc.mode === 'source' ? '편집 화면' : '원문 보기'
  container.querySelector('#btn-save')?.classList.toggle('dirty', isDirty(doc))
}

const ENCODING_LABEL: Readonly<Record<string, string>> = {
  'utf-8': 'UTF-8',
  'utf-16le': 'UTF-16 LE',
  'utf-16be': 'UTF-16 BE',
  'euc-kr': 'EUC-KR (CP949)',
}

export function renderStatusBar(container: HTMLElement, doc: DocState, location: DataLocation | null): void {
  const items = [
    h('span', { class: 'status-path', title: doc.path ?? '' }, doc.path ?? '저장되지 않은 새 문서'),
    h('span', { class: 'bar-spacer' }),
    doc.disk === 'deleted' && h('span', { class: 'status-warn' }, '디스크에 없음'),
    h('span', {}, doc.mode === 'source' ? '원문 모드' : 'WYSIWYG'),
    h('span', {}, `${ENCODING_LABEL[doc.format.encoding]}${doc.format.bom ? ' BOM' : ''}`),
    h('span', {}, doc.format.eol.toUpperCase()),
    location && !location.portable && h('span', { class: 'status-warn', title: location.dir }, '비포터블 모드'),
    h('span', { class: 'status-version', title: `빌드: ${versionLabel()}` }, `v${APP_VERSION}`),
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
