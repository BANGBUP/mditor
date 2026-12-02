import { h } from './dom'
import type { AssociationStatus, DataLocation, Settings } from '../ipc/schemas'

export interface SettingsDeps {
  readonly getSettings: () => Settings
  readonly saveSettings: (s: Settings) => Promise<void>
  readonly location: () => DataLocation | null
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

  dialog.replaceChildren(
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
    h('fieldset', {},
      h('legend', {}, '.md 파일 연결 (현재 사용자만, 관리자 권한 불필요)'),
      status,
      h('div', { class: 'row' },
        h('button', { type: 'button', class: 'bar-btn', onclick: run(deps.register) }, '등록 후 기본 앱 설정 열기'),
        h('button', { type: 'button', class: 'bar-btn', onclick: run(deps.unregister) }, '등록 해제'),
      ),
      h('p', { class: 'muted' }, 'Windows 11에서는 기본 앱을 프로그램이 직접 바꿀 수 없습니다. 열리는 설정 화면에서 .md 의 기본 앱으로 mditor를 고르세요.'),
    ),
    h('fieldset', {},
      h('legend', {}, '데이터 위치'),
      h('p', { class: 'muted' }, location ? `${location.portable ? '포터블' : '비포터블(실행 폴더에 쓸 수 없음)'}: ${location.dir}` : '알 수 없음'),
    ),
    h('div', { class: 'row end' }, h('button', { type: 'button', class: 'bar-btn primary', onclick: () => dialog.close() }, '닫기')),
  )
  dialog.showModal()
  await refreshStatus()
}
