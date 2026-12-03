import { describe, expect, it } from 'vitest'
import { Schema, type Node as ProseNode } from '@milkdown/kit/prose/model'
import { EditorState, TextSelection } from '@milkdown/kit/prose/state'
import { CellSelection } from '@milkdown/kit/prose/tables'
import type { EditorView } from '@milkdown/kit/prose/view'
import { allowedEdits, applyTableEdit, tableEditsAt } from '../../../src/editor/table/structure'

// Mirrors Milkdown's GFM table schema: one header row, then one or more body rows.
const cellSpec = (role: string) => ({
  content: 'paragraph',
  attrs: {
    alignment: { default: 'left' },
    colspan: { default: 1 },
    rowspan: { default: 1 },
    colwidth: { default: null },
  },
  tableRole: role,
  isolating: true,
})
const schema = new Schema({
  nodes: {
    doc: { content: 'block+' },
    paragraph: { content: 'text*', group: 'block' },
    text: {},
    table: { content: 'table_header_row table_row+', group: 'block', tableRole: 'table', isolating: true },
    table_header_row: { content: 'table_header*', tableRole: 'row' },
    table_row: { content: 'table_cell*', tableRole: 'row' },
    table_header: cellSpec('header_cell'),
    table_cell: cellSpec('cell'),
  },
})

const p = (text: string) => schema.nodes.paragraph.create(null, text ? schema.text(text) : null)
const cell = (type: 'table_header' | 'table_cell', text: string, alignment = 'left') =>
  schema.nodes[type].create({ alignment }, p(text))

function makeDoc(): ProseNode {
  const header = schema.nodes.table_header_row.create(null, [cell('table_header', 'a'), cell('table_header', 'b', 'right')])
  const body = [
    ['1', '2'],
    ['3', '4'],
  ].map((r) => schema.nodes.table_row.create(null, r.map((t) => cell('table_cell', t))))
  return schema.nodes.doc.create(null, [schema.nodes.table.create(null, [header, ...body]), p('after')])
}

/** Doc position inside cell (row, col) of the only table. */
function cellInside(doc: ProseNode, row: number, col: number): number {
  const table = doc.child(0)
  let pos = 1
  for (let r = 0; r < row; r += 1) pos += table.child(r).nodeSize
  pos += 1
  for (let c = 0; c < col; c += 1) pos += table.child(row).child(c).nodeSize
  return pos + 2
}

function fakeView(state: EditorState): EditorView & { current: () => EditorState } {
  let now = state
  return {
    get state() {
      return now
    },
    dispatch: (tr: Parameters<EditorView['dispatch']>[0]) => {
      now = now.apply(tr)
    },
    current: () => now,
  } as unknown as EditorView & { current: () => EditorState }
}

function viewAt(row: number, col: number) {
  const doc = makeDoc()
  return fakeView(EditorState.create({ doc, selection: TextSelection.create(doc, cellInside(doc, row, col)) }))
}

const grid = (state: EditorState): string[][] => {
  const rows: string[][] = []
  state.doc.child(0).forEach((row) => {
    const cells: string[] = []
    row.forEach((c) => cells.push(c.textContent))
    rows.push(cells)
  })
  return rows
}

describe('allowedEdits', () => {
  const shape = { top: 1, bottom: 2, left: 0, right: 1, rows: 3, cols: 2 }

  it('allows everything on a body cell of a table with spare rows and columns', () => {
    expect([...allowedEdits(shape)].sort()).toEqual(
      ['colLeft', 'colRight', 'deleteCols', 'deleteRows', 'rowAbove', 'rowBelow'].sort(),
    )
  })

  it('keeps the header row: no row above it and it cannot be deleted', () => {
    const set = allowedEdits({ ...shape, top: 0, bottom: 1 })
    expect(set.has('rowAbove')).toBe(false)
    expect(set.has('deleteRows')).toBe(false)
    expect(set.has('rowBelow')).toBe(true)
  })

  it('keeps at least one body row and one column', () => {
    expect(allowedEdits({ ...shape, top: 1, bottom: 3 }).has('deleteRows')).toBe(false)
    expect(allowedEdits({ ...shape, left: 0, right: 2 }).has('deleteCols')).toBe(false)
  })
})

describe('applyTableEdit', () => {
  it('adds a body row below the header row, aligned like the header', () => {
    const view = viewAt(0, 0)
    expect(applyTableEdit(view, 'rowBelow')).toBe(true)
    const state = view.current()
    expect(grid(state)).toEqual([['a', 'b'], ['', ''], ['1', '2'], ['3', '4']])
    const added = state.doc.child(0).child(1)
    expect(added.type.name).toBe('table_row')
    expect(added.child(1).attrs.alignment).toBe('right')
  })

  it('adds a row above a body row and moves the caret into it', () => {
    const view = viewAt(2, 1)
    expect(applyTableEdit(view, 'rowAbove')).toBe(true)
    const state = view.current()
    expect(grid(state)).toEqual([['a', 'b'], ['1', '2'], ['', ''], ['3', '4']])
    expect(state.selection.$from.node(-2)).toBe(state.doc.child(0).child(2))
  })

  it('adds columns on either side, header cells in the header row', () => {
    const view = viewAt(1, 0)
    expect(applyTableEdit(view, 'colRight')).toBe(true)
    expect(grid(view.current())).toEqual([['a', '', 'b'], ['1', '', '2'], ['3', '', '4']])
    expect(view.current().doc.child(0).child(0).child(1).type.name).toBe('table_header')
    expect(applyTableEdit(view, 'colLeft')).toBe(true)
    expect(grid(view.current())[0]).toHaveLength(4)
  })

  it('deletes the current row and column', () => {
    const view = viewAt(1, 0)
    expect(applyTableEdit(view, 'deleteRows')).toBe(true)
    expect(grid(view.current())).toEqual([['a', 'b'], ['3', '4']])
    const view2 = viewAt(1, 1)
    expect(applyTableEdit(view2, 'deleteCols')).toBe(true)
    expect(grid(view2.current())).toEqual([['a'], ['1'], ['3']])
  })

  it('keeps the caret in the table after deleting the last row or column', () => {
    const view = viewAt(2, 1)
    expect(applyTableEdit(view, 'deleteRows')).toBe(true)
    let state = view.current()
    expect(grid(state)).toEqual([['a', 'b'], ['1', '2']])
    // caret is in the (new) last row, same column — not in the paragraph below
    expect(state.selection.$from.node(-1).textContent).toBe('2')
    expect(applyTableEdit(view, 'deleteCols')).toBe(true)
    state = view.current()
    expect(grid(state)).toEqual([['a'], ['1']])
    expect(state.selection.$from.node(-1).textContent).toBe('1')
  })

  it('adds a row after the last row', () => {
    const view = viewAt(2, 0)
    expect(applyTableEdit(view, 'rowBelow')).toBe(true)
    expect(grid(view.current())).toEqual([['a', 'b'], ['1', '2'], ['3', '4'], ['', '']])
    expect(view.current().doc.lastChild?.textContent).toBe('after')
  })

  it('refuses row edits above or of the header when a range includes it', () => {
    const doc = makeDoc()
    const $a = doc.resolve(cellInside(doc, 0, 0) - 2)
    const $b = doc.resolve(cellInside(doc, 1, 0) - 2)
    const view = fakeView(EditorState.create({ doc, selection: new CellSelection($a, $b) }))
    const set = tableEditsAt(view.state)
    expect(set.has('rowAbove')).toBe(false)
    expect(set.has('deleteRows')).toBe(false)
    expect(applyTableEdit(view, 'deleteRows')).toBe(false)
  })

  it('deletes the column of a dragged range', () => {
    const doc = makeDoc()
    const $a = doc.resolve(cellInside(doc, 1, 1) - 2)
    const $b = doc.resolve(cellInside(doc, 2, 1) - 2)
    const view = fakeView(EditorState.create({ doc, selection: new CellSelection($a, $b) }))
    expect(applyTableEdit(view, 'deleteCols')).toBe(true)
    expect(grid(view.current())).toEqual([['a'], ['1'], ['3']])
  })

  it('refuses to delete every body row of a dragged range', () => {
    const doc = makeDoc()
    // positions just before the cells (row 1, col 0) .. (row 2, col 1)
    const $a = doc.resolve(cellInside(doc, 1, 0) - 2)
    const $b = doc.resolve(cellInside(doc, 2, 1) - 2)
    const view = fakeView(EditorState.create({ doc, selection: new CellSelection($a, $b) }))
    // both body rows selected: deleting them would leave no body row
    expect(tableEditsAt(view.state).has('deleteRows')).toBe(false)
    expect(applyTableEdit(view, 'deleteRows')).toBe(false)
    expect(grid(view.current())).toEqual([['a', 'b'], ['1', '2'], ['3', '4']])
  })

  it('refuses a header-row delete and does nothing outside a table', () => {
    const view = viewAt(0, 0)
    expect(applyTableEdit(view, 'deleteRows')).toBe(false)
    expect(grid(view.current())).toHaveLength(3)

    const doc = schema.nodes.doc.create(null, [p('x')])
    const plain = fakeView(EditorState.create({ doc }))
    expect(tableEditsAt(plain.state).size).toBe(0)
    expect(applyTableEdit(plain, 'rowBelow')).toBe(false)
  })
})
