import { h } from './dom'
import { LABEL, SUMMARY_KINDS, type SummaryKind } from '../table/compute'

export interface TableMenuActions {
  /** Computes one kind for the current context (range / empty cell / filled cell). */
  readonly sumKind: (kind: SummaryKind) => void
  /** Adds or updates whole-table summary rows for the kinds enabled in settings. */
  readonly appendSummary: () => void
  readonly convert: () => void
}

/** Table cells of the WYSIWYG editor (source mode and code blocks are excluded). */
const CELL = '.ProseMirror td, .ProseMirror th'

function cellOf(target: EventTarget | null): Element | null {
  return target instanceof Element ? target.closest(CELL) : null
}

/**
 * Right-click inside a table opens a table menu instead of the browser's.
 * A right-button press on an already selected cell is swallowed so the dragged
 * range survives (the browser would otherwise collapse it to a caret); a press
 * elsewhere moves the caret as usual, so the menu acts on the clicked cell.
 * Returns a teardown.
 */
export function installTableMenu(host: HTMLElement, actions: TableMenuActions): () => void {
  const menu = h('div', { class: 'table-menu', role: 'menu', hidden: true })
  document.body.append(menu)

  const close = (): void => {
    menu.hidden = true
    menu.replaceChildren()
  }

  const item = (label: string, hint: string, run: () => void): HTMLButtonElement => {
    const button = h('button', { type: 'button', role: 'menuitem', class: 'table-menu-item' },
      h('span', {}, label),
      h('span', { class: 'table-menu-hint' }, hint),
    ) as HTMLButtonElement
    // Keep the editor's (cell) selection: never take focus on press.
    button.addEventListener('mousedown', (event) => event.preventDefault())
    button.addEventListener('click', () => {
      close()
      run()
    })
    return button
  }

  const open = (x: number, y: number): void => {
    menu.replaceChildren(
      ...SUMMARY_KINDS.map((kind) => item(LABEL[kind], '선택 범위 아래 · 빈 칸', () => actions.sumKind(kind))),
      h('hr', { class: 'table-menu-sep' }),
      item('표 아래 요약 행', '설정한 항목으로 추가/갱신', actions.appendSummary),
      item('단위 환산기…', 'M/H · M/D · M/M', actions.convert),
    )
    menu.hidden = false
    const { width, height } = menu.getBoundingClientRect()
    menu.style.left = `${Math.max(4, Math.min(x, window.innerWidth - width - 4))}px`
    menu.style.top = `${Math.max(4, Math.min(y, window.innerHeight - height - 4))}px`
  }

  const onMouseDown = (event: MouseEvent): void => {
    if (event.button !== 2) return
    if (cellOf(event.target)?.classList.contains('selectedCell')) {
      event.preventDefault()
      event.stopPropagation()
    }
  }
  const onContextMenu = (event: MouseEvent): void => {
    if (!cellOf(event.target)) return
    event.preventDefault()
    open(event.clientX, event.clientY)
  }
  const onOutside = (event: Event): void => {
    if (!menu.hidden && !(event.target instanceof Node && menu.contains(event.target))) close()
  }
  const onKey = (event: KeyboardEvent): void => {
    if (event.key === 'Escape' && !menu.hidden) close()
  }

  host.addEventListener('mousedown', onMouseDown, true)
  host.addEventListener('contextmenu', onContextMenu)
  document.addEventListener('mousedown', onOutside, true)
  document.addEventListener('keydown', onKey, true)
  document.addEventListener('scroll', close, true)
  window.addEventListener('blur', close)

  return () => {
    host.removeEventListener('mousedown', onMouseDown, true)
    host.removeEventListener('contextmenu', onContextMenu)
    document.removeEventListener('mousedown', onOutside, true)
    document.removeEventListener('keydown', onKey, true)
    document.removeEventListener('scroll', close, true)
    window.removeEventListener('blur', close)
    menu.remove()
  }
}
