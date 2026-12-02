import { EditorView, basicSetup } from 'codemirror'
import { markdown } from '@codemirror/lang-markdown'
import { languages } from '@codemirror/language-data'
import { oneDark } from '@codemirror/theme-one-dark'
import type { EditorHandle, EditorOptions } from './types'
import { getScrollFraction, setScrollFraction } from './scroll'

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
    getScroll: () => getScrollFraction(view.scrollDOM),
    setScroll: (f) => setScrollFraction(view.scrollDOM, f),
    destroy: async () => {
      view.destroy()
      options.root.replaceChildren()
    },
  }
}
