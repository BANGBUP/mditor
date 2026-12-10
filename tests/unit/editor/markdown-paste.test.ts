import { describe, expect, it } from 'vitest'
import { Schema, type Node as ProseNode } from '@milkdown/kit/prose/model'
import { EditorState, TextSelection } from '@milkdown/kit/prose/state'
import type { EditorView } from '@milkdown/kit/prose/view'
import { canHoldCodeBlock, pasteMarkdown, revertToCodeBlock } from '../../../src/editor/markdown-paste'

const schema = new Schema({
  nodes: {
    doc: { content: 'block+' },
    paragraph: { content: 'text*', group: 'block' },
    heading: { content: 'text*', group: 'block', attrs: { level: { default: 1 } } },
    code_block: { content: 'text*', group: 'block', code: true, attrs: { language: { default: '' } } },
    text: {},
    table: { content: 'table_row+', group: 'block', tableRole: 'table', isolating: true },
    table_row: { content: 'table_cell+', tableRole: 'row' },
    table_cell: { content: 'paragraph', tableRole: 'cell', isolating: true },
  },
})
const p = (t: string) => schema.nodes.paragraph.create(null, t ? schema.text(t) : null)

/** Stand-in for Milkdown's parser: "# x" lines become headings, others paragraphs. */
const parse = (md: string): ProseNode =>
  schema.nodes.doc.create(
    null,
    md
      .split('\n')
      .filter((l) => l.trim() !== '')
      .map((l) => (l.startsWith('# ') ? schema.nodes.heading.create(null, schema.text(l.slice(2))) : p(l))),
  )

function viewWith(doc: ProseNode, pos: number) {
  let state = EditorState.create({ doc, selection: TextSelection.create(doc, pos) })
  const view = {
    get state() {
      return state
    },
    dispatch: (tr: Parameters<EditorView['dispatch']>[0]) => {
      state = state.apply(tr)
    },
  } as unknown as EditorView
  return { view, current: () => state }
}

const blocks = (doc: ProseNode) => {
  const out: string[] = []
  doc.forEach((n) => out.push(`${n.type.name}:${n.textContent}`))
  return out
}

describe('pasteMarkdown', () => {
  it('renders the markdown at the caret and reports the pasted range', () => {
    const { view, current } = viewWith(schema.nodes.doc.create(null, [p('before'), p('')]), 9)
    const pasted = pasteMarkdown(view, parse, '# 제목\n본문')
    expect(pasted).not.toBeNull()
    expect(blocks(current().doc)).toEqual(['paragraph:before', 'heading:제목', 'paragraph:본문'])
    expect(current().doc.textBetween(pasted!.from, pasted!.to, '|')).toBe('제목|본문')
  })

  it('returns null when the markdown renders to nothing', () => {
    const { view } = viewWith(schema.nodes.doc.create(null, [p('')]), 1)
    expect(pasteMarkdown(view, parse, '   ')).toBeNull()
  })
})

describe('revertToCodeBlock', () => {
  it('swaps the pasted part for one markdown code block holding the source', () => {
    const { view, current } = viewWith(schema.nodes.doc.create(null, [p('before'), p('')]), 9)
    const pasted = pasteMarkdown(view, parse, '# 제목\n본문')!
    expect(revertToCodeBlock(view, pasted)).toBe(true)
    const doc = current().doc
    expect(blocks(doc)).toContain('code_block:# 제목\n본문')
    expect(blocks(doc)[0]).toBe('paragraph:before')
    let language = ''
    doc.forEach((n) => {
      if (n.type.name === 'code_block') language = n.attrs.language
    })
    expect(language).toBe('markdown')
  })

  it('refuses once the document has changed since the paste', () => {
    const { view, current } = viewWith(schema.nodes.doc.create(null, [p('')]), 1)
    const pasted = pasteMarkdown(view, parse, '# 제목')!
    view.dispatch(view.state.tr.insertText('x', 1))
    const before = current().doc
    expect(revertToCodeBlock(view, pasted)).toBe(false)
    expect(current().doc).toBe(before)
  })
})

describe('pasteMarkdown — inside text', () => {
  it('merges into the line when pasted in the middle of text', () => {
    const { view, current } = viewWith(schema.nodes.doc.create(null, [p('ab')]), 2)
    const pasted = pasteMarkdown(view, parse, 'X')!
    expect(blocks(current().doc)).toEqual(['paragraph:aXb'])
    expect(current().doc.textBetween(pasted.from, pasted.to)).toBe('X')
  })
})

describe('revertToCodeBlock — editor plugins append after the paste', () => {
  it('still swaps when a trailing empty line was appended right after the paste', () => {
    const doc = schema.nodes.doc.create(null, [p('')])
    let state = EditorState.create({ doc, selection: TextSelection.create(doc, 1) })
    const view = {
      get state() {
        return state
      },
      dispatch: (tr: Parameters<EditorView['dispatch']>[0]) => {
        state = state.apply(tr)
        // like Milkdown's trailing-paragraph plugin
        if (state.doc.lastChild?.type.name !== 'paragraph' || state.doc.lastChild.content.size > 0)
          state = state.apply(state.tr.insert(state.doc.content.size, p('')))
      },
    } as unknown as EditorView
    const pasted = pasteMarkdown(view, parse, '# 제목')!
    expect(revertToCodeBlock(view, pasted)).toBe(true)
    expect(blocks(state.doc)[0]).toBe('code_block:# 제목')
  })
})

describe('pastes inside a table cell', () => {
  const tableDoc = () =>
    schema.nodes.doc.create(null, [
      schema.nodes.table.create(null, [
        schema.nodes.table_row.create(null, [schema.nodes.table_cell.create(null, p('')), schema.nodes.table_cell.create(null, p('x'))]),
      ]),
    ])
  // doc(0) table(1) row(2) cell(3) paragraph(4): caret at 4 is inside the first, empty cell
  it('never offers or applies a code block there', () => {
    const doc = tableDoc()
    expect(canHoldCodeBlock(doc, 4)).toBe(false)
    expect(canHoldCodeBlock(schema.nodes.doc.create(null, [p('a')]), 1)).toBe(true)
  })

  it('does not take the whole-line branch where the cell cannot hold the blocks', () => {
    const { view, current } = viewWith(tableDoc(), 4)
    const pasted = pasteMarkdown(view, parse, '# T\nbody')!
    expect(current().doc.textBetween(pasted.from, pasted.to, '|')).toContain('body')
    expect(revertToCodeBlock(view, pasted)).toBe(false)
  })
})
