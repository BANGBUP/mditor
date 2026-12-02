import type { ImageResolver } from '../clipboard/inline-images'
import { documentPayload, selectionHtml, selectionPayload, type ClipboardPayload } from '../clipboard/payload'

export interface CopyHandlerOptions {
  /** Element the copy/keydown listeners are attached to (the editor root). */
  readonly root: HTMLElement
  /** Full markdown of the document, used when nothing is selected. */
  readonly wholeDoc: () => string
  /** Inlines images whose src is a markdown value (whole-document copy). */
  readonly documentResolver: ImageResolver
  /** Inlines images whose src is a resolved webview URL (selection copy). */
  readonly selectionResolver: ImageResolver
  readonly onError: (error: unknown) => void
}

function selectionInside(root: HTMLElement): Selection | null {
  const selection = window.getSelection()
  if (!selection || selection.isCollapsed || selection.rangeCount === 0) return null
  return root.contains(selection.anchorNode) ? selection : null
}

/** Copy from the find bar's inputs (or any form field) must stay a plain copy. */
function fromFormField(event: Event): boolean {
  const target = event.target as HTMLElement | null
  return target?.closest('input, textarea, .find-bar') != null
}

/**
 * Makes plain Ctrl+C put rich HTML on the clipboard. A selection is copied by
 * the native `copy` event (also covers the context-menu "Copy"); the rich HTML
 * goes on synchronously, and when it contains images an inlined version is
 * written asynchronously (so the clipboard is never left empty if that fails).
 * With nothing selected, Ctrl+C copies the whole document — contenteditable
 * fires no `copy` event for a collapsed caret, so a keydown handler covers that.
 * Returns a function that removes both listeners.
 */
export function installCopyHandler(options: CopyHandlerOptions): () => void {
  const onCopy = (event: ClipboardEvent): void => {
    if (fromFormField(event)) return
    const selection = selectionInside(options.root)
    if (!selection) return // collapsed caret: the keydown handler copies the whole document
    try {
      const fragment = selection.getRangeAt(0).cloneContents()
      const text = selection.toString()
      event.preventDefault()
      event.clipboardData?.setData('text/html', selectionHtml(fragment))
      event.clipboardData?.setData('text/plain', text)
      if (fragment.querySelector('img')) {
        void write(selectionPayload(fragment, text, options.selectionResolver), options.onError)
      }
    } catch (error) {
      options.onError(error)
    }
  }

  const onKeydown = (event: KeyboardEvent): void => {
    if (!(event.ctrlKey || event.metaKey) || event.shiftKey || event.altKey) return
    if (event.key.toLowerCase() !== 'c' || fromFormField(event)) return
    if (selectionInside(options.root)) return // a real selection is handled by the copy event
    event.preventDefault()
    try {
      const markdown = options.wholeDoc()
      void write(documentPayload(markdown, options.documentResolver), options.onError)
    } catch (error) {
      options.onError(error)
    }
  }

  options.root.addEventListener('copy', onCopy, true)
  options.root.addEventListener('keydown', onKeydown, true)
  return () => {
    options.root.removeEventListener('copy', onCopy, true)
    options.root.removeEventListener('keydown', onKeydown, true)
  }
}

async function write(build: Promise<ClipboardPayload>, onError: (error: unknown) => void): Promise<void> {
  try {
    const { html, text } = await build
    await navigator.clipboard.write([
      new ClipboardItem({
        'text/html': new Blob([html], { type: 'text/html' }),
        'text/plain': new Blob([text], { type: 'text/plain' }),
      }),
    ])
  } catch (error) {
    onError(error)
  }
}
