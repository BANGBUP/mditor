import type { FindController } from '../editor/find/find-controller'
import type { FindState } from '../search/model'
import { h } from './dom'

export interface FindBar {
  readonly element: HTMLElement
  open(): void
  close(): void
  /** Reflects the controller's latest match count / current index. */
  update(state: FindState): void
  readonly isOpen: boolean
}

/**
 * The find/replace bar shown over the WYSIWYG view. Wires its inputs and
 * buttons to a FindController; Enter finds next, Shift+Enter previous, Esc
 * closes. `onClose` returns focus to the editor.
 */
export function createFindBar(controller: FindController, onClose: () => void): FindBar {
  const count = h('span', { class: 'find-count', 'aria-live': 'polite' }, '0/0')
  const findInput = h('input', { type: 'text', class: 'find-input', placeholder: '찾기', 'aria-label': '찾기' })
  const replaceInput = h('input', { type: 'text', class: 'find-input', placeholder: '바꾸기', 'aria-label': '바꾸기' })
  const caseToggle = h('button', { type: 'button', class: 'find-btn find-case', title: '대소문자 구분' }, 'Aa')

  let open = false
  let caseSensitive = false

  findInput.addEventListener('input', () => controller.setQuery(findInput.value))
  replaceInput.addEventListener('input', () => controller.setReplace(replaceInput.value))
  findInput.addEventListener('keydown', (event) => {
    if (event.key !== 'Enter') return
    event.preventDefault()
    if (event.shiftKey) controller.prev()
    else controller.next()
  })
  replaceInput.addEventListener('keydown', (event) => {
    if (event.key !== 'Enter') return
    event.preventDefault()
    controller.replaceCurrent()
  })
  caseToggle.addEventListener('click', () => {
    caseSensitive = !caseSensitive
    caseToggle.classList.toggle('active', caseSensitive)
    controller.setCaseSensitive(caseSensitive)
  })

  const bar = h(
    'div',
    { class: 'find-bar', role: 'search' },
    h(
      'div',
      { class: 'find-row' },
      findInput,
      caseToggle,
      count,
      h('button', { type: 'button', class: 'find-btn', title: '이전', onclick: () => controller.prev() }, '◀'),
      h('button', { type: 'button', class: 'find-btn', title: '다음', onclick: () => controller.next() }, '▶'),
      h('button', { type: 'button', class: 'find-btn find-close', title: '닫기 (Esc)', onclick: () => instance.close() }, '✕'),
    ),
    h(
      'div',
      { class: 'find-row' },
      replaceInput,
      h('button', { type: 'button', class: 'find-btn', onclick: () => controller.replaceCurrent() }, '바꾸기'),
      h('button', { type: 'button', class: 'find-btn', onclick: () => controller.replaceAll() }, '모두'),
    ),
  )

  bar.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') {
      event.preventDefault()
      instance.close()
    }
  })

  const instance: FindBar = {
    element: bar,
    get isOpen() {
      return open
    },
    update(state) {
      count.textContent = state.matches.length === 0 ? '0/0' : `${state.current + 1}/${state.matches.length}`
    },
    open() {
      open = true
      bar.classList.add('visible')
      findInput.focus()
      findInput.select()
      if (findInput.value) controller.setQuery(findInput.value)
    },
    close() {
      open = false
      caseSensitive = false
      caseToggle.classList.remove('active')
      bar.classList.remove('visible')
      count.textContent = '0/0'
      controller.clear()
      onClose()
    },
  }
  return instance
}
