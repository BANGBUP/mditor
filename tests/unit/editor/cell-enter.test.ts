import { describe, expect, it } from 'vitest'
import { Schema } from '@milkdown/kit/prose/model'
import { EditorState, TextSelection } from '@milkdown/kit/prose/state'
import type { EditorView } from '@milkdown/kit/prose/view'
import { insertCellBreak, installCellEnter, isCellEnter } from '../../../src/editor/table/cell-enter'

const cellSpec = (role: string) => ({
  content: 'paragraph',
  attrs: { colspan: { default: 1 }, rowspan: { default: 1 }, colwidth: { default: null } },
  tableRole: role,
  isolating: true,
})
const schema = new Schema({
  nodes: {
    doc: { content: 'block+' },
    paragraph: { content: 'inline*', group: 'block' },
    text: { group: 'inline' },
    hardbreak: { inline: true, group: 'inline', selectable: false },
    table: { content: 'table_header_row table_row+', group: 'block', tableRole: 'table', isolating: true },
    table_header_row: { content: 'table_header*', tableRole: 'row' },
    table_row: { content: 'table_cell*', tableRole: 'row' },
    table_header: cellSpec('header_cell'),
    table_cell: cellSpec('cell'),
  },
})
const p = (text: string) => schema.nodes.paragraph.create(null, text ? schema.text(text) : null)

function setup(caretInCell: boolean, spanOut = false) {
  const table = schema.nodes.table.create(null, [
    schema.nodes.table_header_row.create(null, [schema.nodes.table_header.create(null, p('h'))]),
    schema.nodes.table_row.create(null, [schema.nodes.table_cell.create(null, p('xy'))]),
  ])
  const doc = schema.nodes.doc.create(null, [table, p('after')])
  // body cell text "xy" starts at: table(0)+1, header row size 5, row open +1, cell open +1, para open +1
  const inCell = 1 + table.child(0).nodeSize + 3 + 1 // between x and y
  const inPara = table.nodeSize + 2
  const selection = spanOut ? TextSelection.create(doc, inCell, inPara) : TextSelection.create(doc, caretInCell ? inCell : inPara)
  let state = EditorState.create({ doc, selection })
  const dom = document.createElement('div')
  const view = {
    dom,
    get state() {
      return state
    },
    dispatch: (tr: Parameters<EditorView['dispatch']>[0]) => {
      state = state.apply(tr)
    },
  } as unknown as EditorView
  return { view, dom, current: () => state }
}

describe('insertCellBreak', () => {
  it('inserts a line break at the caret inside a table cell', () => {
    const { view, current } = setup(true)
    expect(insertCellBreak(view)).toBe(true)
    const cell = current().doc.child(0).child(1).child(0)
    expect(cell.childCount).toBe(1)
    const para = cell.child(0)
    expect([para.child(0).text, para.child(1).type.name, para.child(2).text]).toEqual(['x', 'hardbreak', 'y'])
  })

  it('stays out of the way outside tables', () => {
    const { view, current } = setup(false)
    const before = current().doc
    expect(insertCellBreak(view)).toBe(false)
    expect(current().doc).toBe(before)
  })
})

describe('insertCellBreak — selection leaving the cell', () => {
  it('does nothing when the selection runs out of the cell', () => {
    const { view, current } = setup(true, true)
    const before = current().doc
    expect(insertCellBreak(view)).toBe(false)
    expect(current().doc).toBe(before)
  })
})

describe('installCellEnter', () => {
  const enter = () => new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true })

  function mount() {
    const ctx = setup(true)
    const root = document.createElement('div')
    root.append(ctx.dom)
    document.body.append(root)
    const remove = installCellEnter(ctx.view, root)
    return { ...ctx, root, remove }
  }

  it('inserts a break for Enter typed in the editor body', () => {
    const { dom, current, remove } = mount()
    const before = current().doc
    dom.dispatchEvent(enter())
    expect(current().doc).not.toBe(before)
    remove()
  })

  it('leaves an Enter another handler already took (e.g. the slash menu)', () => {
    const { dom, current, remove } = mount()
    const before = current().doc
    const event = enter()
    event.preventDefault()
    dom.dispatchEvent(event)
    expect(current().doc).toBe(before)
    remove()
  })

  it('leaves Enter typed in an input such as the link editor', () => {
    const { root, dom, current, remove } = mount()
    const before = current().doc
    const outside = document.createElement('input')
    root.append(outside)
    outside.dispatchEvent(enter())
    const inside = document.createElement('input')
    dom.append(inside)
    inside.dispatchEvent(enter())
    expect(current().doc).toBe(before)
    remove()
  })
})

describe('isCellEnter', () => {
  const key = (init: KeyboardEventInit & { isComposing?: boolean; keyCode?: number }) =>
    ({ key: 'Enter', ctrlKey: false, altKey: false, metaKey: false, isComposing: false, keyCode: 13, ...init }) as KeyboardEvent

  it('takes plain and Shift+Enter', () => {
    expect(isCellEnter(key({}))).toBe(true)
    expect(isCellEnter(key({ shiftKey: true }))).toBe(true)
  })

  it('ignores IME composition (Korean input commits with Enter) and modified keys', () => {
    expect(isCellEnter(key({ isComposing: true }))).toBe(false)
    expect(isCellEnter(key({ keyCode: 229 }))).toBe(false)
    expect(isCellEnter(key({ ctrlKey: true }))).toBe(false)
    expect(isCellEnter(key({ key: 'a' }))).toBe(false)
  })
})
