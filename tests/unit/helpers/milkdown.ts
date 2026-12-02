import { Editor, rootCtx, defaultValueCtx } from '@milkdown/kit/core'
import { commonmark } from '@milkdown/kit/preset/commonmark'
import { gfm } from '@milkdown/kit/preset/gfm'
import { getMarkdown } from '@milkdown/kit/utils'

/** Round-trips markdown through a headless Milkdown editor (same serializer as the app). */
export async function normalize(md: string): Promise<string> {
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
    return editor.action(getMarkdown())
  } finally {
    await editor.destroy()
  }
}
