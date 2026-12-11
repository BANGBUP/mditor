import { Crepe } from '@milkdown/crepe'
import { editorViewCtx, parserCtx, remarkStringifyOptionsCtx } from '@milkdown/kit/core'
import { installMarkdownPaste, type MarkdownParser } from './markdown-paste'
import { $remark } from '@milkdown/kit/utils'
import { breakHandler, cellBrToBreak } from './table/cell-breaks'
import { installCellEnter } from './table/cell-enter'
import type { EditorView } from '@milkdown/kit/prose/view'
import { oneDark } from '@codemirror/theme-one-dark'
import type { EditorHandle, EditorOptions } from './types'
import { getScrollFraction, setScrollFraction } from './scroll'
import { installCopyHandler } from './copy'
import { installFind } from './find/find-controller'
import { installTooltips } from './tooltips'
import { appendTableSummary, runTableSum } from './table/prosemirror-table'
import { installCellDragSelect } from './table/cell-drag-select'
import { applyTableEdit, selectCellAt, tableEditsAt } from './table/structure'
import { installTablePaste } from './table/paste-tables'
import type { ImageResolver } from '../clipboard/inline-images'
import { createFindBar } from '../ui/find-bar'
import { t } from '../i18n'

export interface WysiwygOptions extends EditorOptions {
  readonly dark: boolean
  /** Maps a markdown image src to a URL the webview can load ('' hides it). */
  readonly resolveImage: (src: string) => string
  /** Stores a pasted/dropped image and returns the src to write into markdown. */
  readonly uploadImage: (file: File) => Promise<string>
  readonly scroller: HTMLElement
  /** Full markdown of the document, for a whole-document copy (covers all pages). */
  readonly wholeDoc: () => string
  /** Inlines images referenced by a markdown src (whole-document copy). */
  readonly documentResolver: ImageResolver
  /** Inlines images referenced by a resolved webview URL (selection copy). */
  readonly selectionResolver: ImageResolver
  readonly onError: (error: unknown) => void
}

/** Word-like editor: always rendered, serialised to markdown behind the scenes. */
export async function createWysiwyg(options: WysiwygOptions): Promise<EditorHandle> {
  const crepe = new Crepe({
    root: options.root,
    defaultValue: options.markdown,
    features: {
      [Crepe.Feature.AI]: false,
      [Crepe.Feature.TopBar]: true,
    },
    featureConfigs: {
      [Crepe.Feature.Placeholder]: { text: t().editor.placeholder, mode: 'doc' },
      [Crepe.Feature.ImageBlock]: {
        proxyDomURL: options.resolveImage,
        onUpload: options.uploadImage,
        inlineOnUpload: options.uploadImage,
        blockOnUpload: options.uploadImage,
        blockCaptionPlaceholderText: t().editor.imageCaption,
        blockUploadPlaceholderText: t().editor.pasteImageUrl,
        inlineUploadPlaceholderText: t().editor.pasteImageUrl,
        blockUploadButton: t().editor.chooseImageFile,
        inlineUploadButton: t().editor.imageFile,
      },
      [Crepe.Feature.CodeMirror]: { theme: options.dark ? oneDark : [] },
    },
  })

  // A line break inside a table cell is `<br>` in markdown: read it as a real
  // break (not literal text) and write it back as `<br>` (not a space).
  crepe.editor
    .config((ctx) => {
      ctx.update(remarkStringifyOptionsCtx, (prev) => ({
        ...prev,
        handlers: { ...prev.handlers, break: breakHandler },
      }))
    })
    .use($remark('cellBrToBreak', () => cellBrToBreak))

  crepe.on((listener) => {
    listener.markdownUpdated((_ctx, markdown) => options.onChange(markdown))
  })
  await crepe.create()

  const removeCopy = installCopyHandler({
    root: options.root,
    wholeDoc: options.wholeDoc,
    documentResolver: options.documentResolver,
    selectionResolver: options.selectionResolver,
    onError: options.onError,
  })

  const focusEditor = () => options.root.querySelector<HTMLElement>('.ProseMirror')?.focus()
  const removeTooltips = installTooltips(options.root)

  let view: EditorView | null = null
  try {
    view = crepe.editor.action((ctx) => ctx.get(editorViewCtx))
  } catch (error) {
    options.onError(error)
  }
  const find = view ? setUpFind(view, options.root, focusEditor) : null
  const removeCellDrag = view ? installCellDragSelect(view, options.root) : () => {}
  const removeTablePaste = view ? installTablePaste(view, options.root, options.onError) : () => {}
  const removeCellEnter = view ? installCellEnter(view, options.root) : () => {}
  // Registered after the table paste, so a table paste is handled there first.
  const removeMarkdownPaste = view ? installMarkdownPaste(view, options.root, markdownParser(crepe), options.onError) : () => {}

  return {
    getMarkdown: () => crepe.getMarkdown(),
    focus: focusEditor,
    insertText: (text) => {
      // Guard against a non-text selection (e.g. a selected image block) where
      // inserting text would throw; the controller also reports any failure.
      if (!view || !view.state.selection.$from.parent.isTextblock) return
      view.dispatch(view.state.tr.insertText(text).scrollIntoView())
      focusEditor()
    },
    tableSum: (config, kinds, onFilledCell) => (view ? runTableSum(view, config, kinds, onFilledCell) : { kind: 'none' }),
    tableAppendSummary: (config, kinds) => (view ? appendTableSummary(view, config, kinds) : { kind: 'none' }),
    tableEdits: () => (view ? tableEditsAt(view.state) : new Set()),
    tableEdit: (edit) => {
      if (!view || !applyTableEdit(view, edit)) return false
      focusEditor()
      return true
    },
    selectCellAt: (x, y) => {
      if (view) selectCellAt(view, x, y)
    },
    getScroll: () => getScrollFraction(options.scroller),
    setScroll: (f) => setScrollFraction(options.scroller, f),
    destroy: async () => {
      removeCopy()
      removeTooltips()
      removeCellDrag()
      removeTablePaste()
      removeCellEnter()
      removeMarkdownPaste()
      find?.remove()
      await crepe.destroy()
      options.root.replaceChildren()
    },
  }
}

/** Milkdown's markdown parser, read when a paste needs it. */
function markdownParser(crepe: Crepe): MarkdownParser {
  return (markdown) => crepe.editor.action((ctx) => ctx.get(parserCtx))(markdown)
}

/** Installs the find bar and its Ctrl+F / Esc bindings; returns a teardown. */
function setUpFind(view: EditorView, root: HTMLElement, focusEditor: () => void): { remove: () => void } {
  const controller = installFind(view, (state) => bar.update(state))
  const bar = createFindBar(controller, focusEditor)
  root.append(bar.element)

  const onKeydown = (event: KeyboardEvent): void => {
    if ((event.ctrlKey || event.metaKey) && !event.shiftKey && !event.altKey && event.key.toLowerCase() === 'f') {
      event.preventDefault()
      bar.open()
    }
  }
  root.addEventListener('keydown', onKeydown, true)

  return {
    remove: () => {
      root.removeEventListener('keydown', onKeydown, true)
      bar.element.remove()
    },
  }
}
