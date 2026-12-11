import { DOMParser as ProseDOMParser, type Fragment } from '@milkdown/kit/prose/model'
import type { EditorView } from '@milkdown/kit/prose/view'
import { normalizeTables } from '../../clipboard/normalize-tables'
import { replaceEmptyLine } from '../block-insert'

/**
 * Makes pasting rich HTML that contains a table (e.g. copied from Confluence)
 * produce a clean, column-aligned table in the WYSIWYG editor.
 *
 * Crepe's default paste parses the source HTML directly, so merged cells
 * (rowspan/colspan) and multi-line cells drift out of alignment. This intercepts
 * such a paste, flattens every table to a rectangular grid first, then parses the
 * normalised HTML into the editor's schema. Pastes without a table are left to
 * the editor's own handling. Returns a teardown that removes the listener.
 */
function allBlocks(content: Fragment): boolean {
  let blocks = content.childCount > 0
  content.forEach((node) => {
    blocks = blocks && node.isBlock
  })
  return blocks
}

export function installTablePaste(view: EditorView, root: HTMLElement, onError: (error: unknown) => void): () => void {
  const onPaste = (event: ClipboardEvent): void => {
    const html = event.clipboardData?.getData('text/html') ?? ''
    if (!/<table\b/i.test(html) || typeof DOMParser === 'undefined') return
    try {
      const body = new DOMParser().parseFromString(normalizeTables(html), 'text/html').body
      const slice = ProseDOMParser.fromSchema(view.state.schema).parseSlice(body)
      if (slice.content.size === 0) return
      event.preventDefault()
      event.stopImmediatePropagation()
      // parseSlice opens the slice as far as it can; on an empty line its
      // top-level blocks go in whole instead of leaving the line behind.
      const onEmptyLine = allBlocks(slice.content) ? replaceEmptyLine(view.state, slice.content) : null
      view.dispatch(onEmptyLine?.tr ?? view.state.tr.replaceSelection(slice).scrollIntoView())
    } catch (error) {
      // Leave the native paste to run (preventDefault only fires on success).
      onError(error)
    }
  }

  root.addEventListener('paste', onPaste, true)
  return () => root.removeEventListener('paste', onPaste, true)
}
