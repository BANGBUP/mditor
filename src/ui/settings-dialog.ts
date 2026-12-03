import { h } from './dom'
import type { AssociationStatus, DataLocation, Settings } from '../ipc/schemas'
import { loadEffortConfig, loadSumKinds, saveEffortConfig, saveSumKinds } from '../table/config'
import { LABEL, SUMMARY_KINDS, type SummaryKind } from '../table/compute'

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
      onError('설정을 저장하지 못했습니다 (브라우저 저장소를 쓸 수 없음)')
    }
  }
  const enabled = new Set(loadSumKinds())
  const labels = SUMMARY_KINDS.map((kind) => {
    const box = h('input', { type: 'checkbox', ...(enabled.has(kind) ? { checked: true } : {}) }) as HTMLInputElement
    box.addEventListener('change', () => save(box))
    boxes.set(kind, box)
    return h('label', {}, box, ` ${LABEL[kind]}`)
  })
  return h('fieldset', {},
    h('legend', {}, '∑ 합계 버튼이 계산할 항목'),
    ...labels,
    h('p', { class: 'muted' }, '하나 이상 선택. 표에서 우클릭하면 항목을 골라 바로 계산할 수도 있습니다.'),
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

const ASSOCIATION_TEXT: Readonly<Record<AssociationStatus, string>> = {
  registered: '등록됨: .md 파일의 "연결 프로그램" 목록에 mditor가 있습니다.',
  stale: '이전 위치의 mditor로 등록되어 있습니다. 다시 등록하세요.',
  none: '등록되지 않음',
}

export async function openSettingsDialog(dialog: HTMLDialogElement, deps: SettingsDeps): Promise<void> {
  const settings = deps.getSettings()
  const status = h('p', { class: 'muted' }, '확인 중…')
  const refreshStatus = async () => {
    try {
      status.textContent = ASSOCIATION_TEXT[await deps.associationStatus()]
    } catch (e) {
      status.textContent = '확인할 수 없음'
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
    h('legend', {}, '공수 환산 (∑ 합계에서 M/H·M/D·M/M 더할 때)'),
    h('label', {}, '1일 = ', effortNumber('hoursPerDay'), ' M/H'),
    h('label', {}, '1월 = ', effortNumber('daysPerMonth'), ' M/D'),
    h('p', { class: 'muted' }, '예: 1일=8h, 1월=20일이면 1M/M = 160M/H. 단위 없는 숫자는 같은 열의 단위로 봅니다.'),
  )
  const sumFieldset = sumKindsFieldset(deps.onError)

  const associationFieldset = deps.fileAssociation
    ? h('fieldset', {},
        h('legend', {}, '.md 파일 연결 (현재 사용자만, 관리자 권한 불필요)'),
        status,
        h('div', { class: 'row' },
          h('button', { type: 'button', class: 'bar-btn', onclick: run(deps.register) }, '등록 후 기본 앱 설정 열기'),
          h('button', { type: 'button', class: 'bar-btn', onclick: run(deps.unregister) }, '등록 해제'),
        ),
        h('p', { class: 'muted' }, 'Windows 11에서는 기본 앱을 프로그램이 직접 바꿀 수 없습니다. 열리는 설정 화면에서 .md 의 기본 앱으로 mditor를 고르세요.'),
      )
    : null

  const children: (HTMLElement | null)[] = [
    h('h2', {}, '설정'),
    h('fieldset', {},
      h('legend', {}, '테마'),
      h('label', {}, h('input', { type: 'radio', name: 'theme', ...(settings.theme === 'light' ? { checked: true } : {}), onchange: () => update({ theme: 'light' }) }), ' 밝게'),
      h('label', {}, h('input', { type: 'radio', name: 'theme', ...(settings.theme === 'dark' ? { checked: true } : {}), onchange: () => update({ theme: 'dark' }) }), ' 어둡게'),
    ),
    h('fieldset', {},
      h('legend', {}, '이미지'),
      h('label', {},
        h('input', {
          type: 'checkbox',
          ...(settings.remoteImages ? { checked: true } : {}),
          onchange: (e: Event) => update({ remoteImages: (e.target as HTMLInputElement).checked }),
        }),
        ' 인터넷 이미지(https://) 불러오기',
      ),
    ),
    sumFieldset,
    effortFieldset,
    associationFieldset,
    h('fieldset', {},
      h('legend', {}, '데이터 위치'),
      h('p', { class: 'muted' }, location ? `${location.portable ? '포터블' : '비포터블(실행 폴더에 쓸 수 없음)'}: ${location.dir}` : '알 수 없음'),
    ),
    h('div', { class: 'row end' }, h('button', { type: 'button', class: 'bar-btn primary', onclick: () => dialog.close() }, '닫기')),
  ]

  dialog.replaceChildren(...children.filter((x): x is HTMLElement => x !== null))
  dialog.showModal()
  if (deps.fileAssociation) await refreshStatus()
}
