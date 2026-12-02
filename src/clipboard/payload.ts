import { inlineImages, type ImageResolver } from './inline-images'
import { markdownToHtml } from './markdown-html'
import { fragmentToHtml } from './selection-html'
import { sanitizeHtml } from './sanitize'

/** What gets written to the clipboard: rich HTML plus a plain-text fallback. */
export interface ClipboardPayload {
  readonly html: string
  readonly text: string
}

/** Sanitised HTML for a selection, for the synchronous (no-image) clipboard path. */
export function selectionHtml(fragment: DocumentFragment): string {
  return sanitizeHtml(fragmentToHtml(fragment))
}

/** Sanitised HTML for a whole markdown document, for routing and plain-text copies. */
export function documentHtml(markdown: string): string {
  return markdownToHtml(markdown)
}

/**
 * Copy of a selection. Images are inlined on the raw fragment first, then the
 * result is sanitised — so the webview's own image URLs (whatever scheme) are
 * read before a sanitiser could strip them, while scripts are still removed.
 */
export async function selectionPayload(
  fragment: DocumentFragment,
  text: string,
  resolve: ImageResolver,
): Promise<ClipboardPayload> {
  const html = sanitizeHtml(await inlineImages(fragmentToHtml(fragment), resolve))
  return { html, text }
}

/**
 * Copy of the whole document: the full markdown is rendered and sanitised (so
 * paged documents are copied entire), then its images — referenced by relative
 * markdown paths that survive sanitising — are inlined.
 */
export async function documentPayload(markdown: string, resolve: ImageResolver): Promise<ClipboardPayload> {
  return { html: await inlineImages(documentHtml(markdown), resolve), text: markdown }
}
