import { h } from './dom'
import { SUMMARY_KINDS, summaryLabel, type SummaryKind } from '../table/compute'
import { t } from '../i18n'
import type { TableEdit } from '../editor/table/structure'

export interface TableMenuActions {
  /** Computes one kind for the current context (range / empty cell / filled cell). */
  readonly sumKind: (kind: SummaryKind) => void
  /** Adds or updates whole-table summary rows for the kinds enabled in settings. */
  readonly appendSummary: () => void
  readonly convert: () => void
  /** Row/column edits allowed at the current selection. */
  readonly edits: () => ReadonlySet<TableEdit>
  readonly edit: (edit: TableEdit) => void
  /** Moves the caret into the cell at a screen point. */
  readonly selectCellAt: (x: number, y: number) => void
}

/** Row/column items as [edit, label, hint], in the UI language. */
function editItems(): readonly (readonly [TableEdit, string, string])[] {
  const text = t().table.menu
  return [
    ['rowAbove', text.rowAbove, ''],
    ['rowBelow', text.rowBelow, ''],
    ['colLeft', text.colLeft, ''],
    ['colRight', text.colRight, ''],
    ['deleteRows', text.deleteRows, text.allSelectedRows],
    ['deleteCols', text.deleteCols, text.allSelectedCols],
  ]
}

/** Table cells of the WYSIWYG editor (source mode and code blocks are excluded). */
const CELL = '.ProseMirror td, .ProseMirror th'

function cellOf(target: EventTarget | null): Element | null {
  return target instanceof Element ? target.closest(CELL) : null
}

/**
 * Right-click inside a table opens a table menu instead of the browser's.
 * A right-button press on an already selected cell is swallowed so the dragged
 * range survives (the browser would otherwise collapse it to a caret); on any
 * other cell the caret is moved there, so the menu acts on the clicked cell.
 * Returns a teardown.
 */
export function installTableMenu(host: HTMLElement, actions: TableMenuActions): () => void {
  const menu = h('div', { class: 'table-menu', role: 'menu', hidden: true })
  document.body.append(menu)

  const close = (): void => {
    menu.hidden = true
    menu.replaceChildren()
  }

  const item = (label: string, hint: string, run: () => void, enabled = true): HTMLButtonElement => {
    // aria-disabled rather than `disabled`: a disabled button gets no mousedown,
    // so the focus guard below would not run and the editor would lose focus.
    const button = h('button', { type: 'button', role: 'menuitem', class: 'table-menu-item', ...(enabled ? {} : { 'aria-disabled': 'true' }) },
      h('span', {}, label),
      h('span', { class: 'table-menu-hint' }, hint),
    ) as HTMLButtonElement
    // Keep the editor's (cell) selection: never take focus on press.
    button.addEventListener('mousedown', (event) => event.preventDefault())
    button.addEventListener('click', () => {
      if (!enabled) return
      close()
      run()
    })
    return button
  }

  const open = (x: number, y: number): void => {
    const allowed = actions.edits()
    const text = t().table.menu
    const edits = editItems()
    const editItem = ([edit, label, hint]: readonly [TableEdit, string, string]): HTMLButtonElement =>
      item(label, hint, () => actions.edit(edit), allowed.has(edit))
    menu.replaceChildren(
      ...edits.slice(0, 4).map(editItem),
      h('hr', { class: 'table-menu-sep' }),
      ...edits.slice(4).map(editItem),
      h('hr', { class: 'table-menu-sep' }),
      ...SUMMARY_KINDS.map((kind) => item(summaryLabel(kind), text.kindHint, () => actions.sumKind(kind))),
      h('hr', { class: 'table-menu-sep' }),
      item(text.summaryRows, text.summaryRowsHint, actions.appendSummary),
      item(text.converter, 'M/H · M/D · M/M', actions.convert),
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
    const cell = cellOf(event.target)
    if (!cell) return
    event.preventDefault()
    // Not every browser moves the caret on a right-click (Firefox does not), so
    // put it in the clicked cell ourselves; a selected range is left as it is.
    if (!cell.classList.contains('selectedCell')) actions.selectCellAt(event.clientX, event.clientY)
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
