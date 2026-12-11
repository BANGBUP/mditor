import { describe, expect, it } from 'vitest'
import { Fragment, Schema, type Node as ProseNode } from '@milkdown/kit/prose/model'
import { EditorState, TextSelection } from '@milkdown/kit/prose/state'
import { replaceEmptyLine } from '../../../src/editor/block-insert'

const schema = new Schema({
  nodes: {
    doc: { content: 'block+' },
    paragraph: { content: 'text*', group: 'block' },
    text: {},
    table: { content: 'table_row+', group: 'block', tableRole: 'table', isolating: true },
    table_row: { content: 'table_cell+', tableRole: 'row' },
    table_cell: { content: 'paragraph', tableRole: 'cell', isolating: true },
  },
})
const p = (t: string) => schema.nodes.paragraph.create(null, t ? schema.text(t) : null)
const table = (t: string) =>
  schema.nodes.table.create(null, schema.nodes.table_row.create(null, schema.nodes.table_cell.create(null, p(t))))
const stateAt = (doc: ProseNode, pos: number) =>
  EditorState.create({ doc, selection: TextSelection.create(doc, pos) })
const names = (doc: ProseNode) => {
  const out: string[] = []
  doc.forEach((n) => out.push(`${n.type.name}:${n.textContent}`))
  return out
}

describe('replaceEmptyLine', () => {
  it('replaces an empty line with the blocks instead of leaving it above them', () => {
    const state = stateAt(schema.nodes.doc.create(null, [p('intro'), p('')]), 8)
    const plan = replaceEmptyLine(state, Fragment.from(table('cell')))
    expect(plan).not.toBeNull()
    const doc = state.apply(plan!.tr).doc
    expect(names(doc)).toEqual(['paragraph:intro', 'table:cell'])
    expect(doc.textBetween(plan!.from, plan!.to, '|')).toBe('cell')
  })

  it('does nothing on a line that has text', () => {
    const state = stateAt(schema.nodes.doc.create(null, [p('intro')]), 3)
    expect(replaceEmptyLine(state, Fragment.from(table('cell')))).toBeNull()
  })

  it('does nothing in an empty table cell, which cannot hold a table', () => {
    const state = stateAt(schema.nodes.doc.create(null, [table('')]), 4)
    expect(replaceEmptyLine(state, Fragment.from(table('x')))).toBeNull()
  })

  it('does nothing for a range selection', () => {
    const doc = schema.nodes.doc.create(null, [p(''), p('ab')])
    const state = EditorState.create({ doc, selection: TextSelection.create(doc, 1, 5) })
    expect(replaceEmptyLine(state, Fragment.from(p('x')))).toBeNull()
  })
})
