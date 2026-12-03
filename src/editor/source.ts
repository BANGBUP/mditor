import { EditorView, basicSetup } from 'codemirror'
import { markdown } from '@codemirror/lang-markdown'
import { languages } from '@codemirror/language-data'
import { oneDark } from '@codemirror/theme-one-dark'
import type { EditorHandle, EditorOptions } from './types'
import { getScrollFraction, setScrollFraction } from './scroll'
import { runSourceTableSum } from './table/source-table'
import { htmlToMarkdown, looksStructured } from '../clipboard/html-to-markdown'

export interface SourceOptions extends EditorOptions {
  readonly dark: boolean
}

/** Raw markdown editor (escape hatch and mode for very large files). */
export async function createSource(options: SourceOptions): Promise<EditorHandle> {
  const view = new EditorView({
    doc: options.markdown,
    parent: options.root,
    extensions: [
      basicSetup,
      markdown({ codeLanguages: languages }),
      EditorView.lineWrapping,
      // Pasting structured HTML (e.g. from Confluence) converts to markdown;
      // plain/inline pastes fall through to the default behaviour.
      EditorView.domEventHandlers({
        paste: (event, view) => {
          const html = event.clipboardData?.getData('text/html') ?? ''
          if (!looksStructured(html)) return false
          const md = htmlToMarkdown(html)
          if (md === '') return false
          event.preventDefault()
          view.dispatch(view.state.replaceSelection(md), { scrollIntoView: true })
          return true
        },
      }),
      ...(options.dark ? [oneDark] : []),
      EditorView.updateListener.of((update) => {
        if (update.docChanged) options.onChange(update.state.doc.toString())
      }),
    ],
  })
  return {
    getMarkdown: () => view.state.doc.toString(),
    focus: () => view.focus(),
    insertText: (text) => {
      view.dispatch(view.state.replaceSelection(text), { scrollIntoView: true })
      view.focus()
    },
    tableSum: (config, kinds) => runSourceTableSum(view, config, kinds),
    tableAppendSummary: (config, kinds) => runSourceTableSum(view, config, kinds),
    // Row/column editing is a WYSIWYG feature; in source mode edit the text.
    tableEdits: () => new Set(),
    tableEdit: () => false,
    selectCellAt: () => {},
    getScroll: () => getScrollFraction(view.scrollDOM),
    setScroll: (f) => setScrollFraction(view.scrollDOM, f),
    destroy: async () => {
      view.destroy()
      options.root.replaceChildren()
    },
  }
}
