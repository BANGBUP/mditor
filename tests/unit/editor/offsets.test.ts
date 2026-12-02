import { Editor, editorViewCtx, defaultValueCtx, rootCtx } from '@milkdown/kit/core'
import { commonmark } from '@milkdown/kit/preset/commonmark'
import { gfm } from '@milkdown/kit/preset/gfm'
import { describe, expect, it } from 'vitest'
import { findMatches } from '../../../src/search/find'
import { textMap } from '../../../src/editor/find/offsets'

async function docTextMap(md: string) {
  const root = document.createElement('div')
  const editor = await Editor.make()
    .config((ctx) => {
      ctx.set(rootCtx, root)
      ctx.set(defaultValueCtx, md)
    })
    .use(commonmark)
    .use(gfm)
    .create()
  try {
    const view = editor.action((ctx) => ctx.get(editorViewCtx))
    const map = textMap(view.state.doc)
    return { map, doc: view.state.doc }
  } finally {
    await editor.destroy()
  }
}

describe('textMap', () => {
  it('flattens block text with newlines between blocks', async () => {
    const { map } = await docTextMap('# 제목\n\n본문 문장')
    expect(map.text).toBe('제목\n본문 문장')
  })

  it('maps match offsets back to positions that slice the same text', async () => {
    const { map, doc } = await docTextMap('abc def abc')
    const matches = findMatches(map.text, 'abc', { caseSensitive: true })
    expect(matches).toHaveLength(2)
    for (const match of matches) {
      const from = map.posAt(match.from)
      const to = map.posAt(match.to)
      expect(doc.textBetween(from, to)).toBe('abc')
    }
  })

  it('locates text inside the second block', async () => {
    const { map, doc } = await docTextMap('first\n\nsecond target')
    const matches = findMatches(map.text, 'target', { caseSensitive: false })
    expect(matches).toHaveLength(1)
    const from = map.posAt(matches[0].from)
    expect(doc.textBetween(from, map.posAt(matches[0].to))).toBe('target')
  })
})
