import { DEFAULT_FORMAT, type DocPayload, type TextFormat } from '../ipc/schemas'
import { preserveMarkdown } from '../preserve/merge'
import { splitFrontmatter } from '../preserve/frontmatter'
import { basename } from '../media/image-src'
import { keepPageEnding, pageAt, pageStart, paginate, referenceDefinitions, type PageInfo } from '../paging/paginate'
import { APP_VERSION } from '../version'
import { t } from '../i18n'

export type EditorMode = 'wysiwyg' | 'source'
export type DiskState = 'ok' | 'changed' | 'deleted'

/**
 * Immutable state of the document shown in a window.
 *
 * The text is split into `pages` (one page unless the file is large); only `page`
 * is mounted in the editor. `original`/`baseline`/`current` describe that editor
 * session: the page text it was loaded with, the editor's serialisation of it right
 * after loading, and its serialisation now.
 */
export interface DocState {
  readonly path: string | null
  readonly format: TextFormat
  /** Disk hash we last read or wrote; used to detect conflicting writes. */
  readonly hash: string | null
  /** The file could not be decoded exactly; saving may replace characters. */
  readonly lossy: boolean
  /** What is on disk (LF). */
  readonly saved: string
  readonly pages: readonly PageInfo[]
  readonly page: number
  /** Link reference definitions of the whole document, appended to each page for rendering. */
  readonly definitions: string
  /** Committed pages differ from `saved`. */
  readonly pagesDirty: boolean
  readonly original: string
  readonly baseline: string
  readonly current: string
  readonly mode: EditorMode
  readonly disk: DiskState
}

/** Above this size even paging is slow to prepare; such files open as source. */
export const LARGE_DOCUMENT_CHARS = 20_000_000

function layout(text: string, mode: EditorMode, page: number) {
  const pages = mode === 'source' ? [{ text, title: '' }] : paginate(text)
  const index = Math.max(0, Math.min(page, pages.length - 1))
  return {
    pages,
    page: index,
    definitions: pages.length > 1 ? referenceDefinitions(text) : '',
    original: pages[index].text,
    baseline: pages[index].text,
    current: pages[index].text,
    mode,
  }
}

export function emptyDoc(): DocState {
  return {
    path: null,
    format: DEFAULT_FORMAT,
    hash: null,
    lossy: false,
    saved: '',
    pagesDirty: false,
    disk: 'ok',
    ...layout('', 'wysiwyg', 0),
  }
}

/** The mode a freshly opened document should use: gigantic files open as source. */
export function modeFor(text: string, preferred: EditorMode): EditorMode {
  return text.length > LARGE_DOCUMENT_CHARS ? 'source' : preferred
}

export function loaded(payload: DocPayload, mode: EditorMode, page = 0): DocState {
  return {
    path: payload.path,
    format: payload.format,
    hash: payload.hash,
    lossy: payload.lossy,
    saved: payload.text,
    pagesDirty: false,
    disk: 'ok',
    ...layout(payload.text, mode, page),
  }
}

/** Text handed to the editor for the current page. */
export function editorInput(doc: DocState): string {
  if (doc.mode === 'source') return doc.original
  const body = splitFrontmatter(doc.original).body
  return doc.definitions ? `${body}\n\n${doc.definitions}\n` : body
}

/** The editor finished loading and serialised its input as `baseline`. */
export function sessionStarted(doc: DocState, baseline: string): DocState {
  return doc.mode === 'source' ? doc : { ...doc, baseline, current: baseline }
}

export function edited(doc: DocState, current: string): DocState {
  return current === doc.current ? doc : { ...doc, current }
}

/** Source text of the page being edited, with untouched blocks preserved. */
export function currentPageText(doc: DocState): string {
  if (doc.mode === 'source') return doc.current
  const merged = preserveMarkdown(doc.original, doc.baseline, doc.current)
  const isLast = doc.page === doc.pages.length - 1
  return isLast ? merged : keepPageEnding(merged, doc.original)
}

/** Exactly what would be written to disk now. */
export function textToSave(doc: DocState): string {
  if (doc.pages.length === 1) return currentPageText(doc)
  return doc.pages.map((p, i) => (i === doc.page ? currentPageText(doc) : p.text)).join('')
}

export function isEdited(doc: DocState): boolean {
  return doc.current !== doc.baseline || doc.pagesDirty
}

export function isDirty(doc: DocState): boolean {
  return isEdited(doc) || (doc.disk === 'deleted' && doc.path !== null)
}

/** Commits the current page and moves to another one (the editor is remounted afterwards). */
export function goToPage(doc: DocState, index: number): DocState {
  const pageText = currentPageText(doc)
  const pages = doc.pages.map((p, i) => (i === doc.page ? { ...p, text: pageText } : p))
  const target = Math.max(0, Math.min(index, pages.length - 1))
  const joined = pages.map((p) => p.text).join('')
  return {
    ...doc,
    pages,
    page: target,
    pagesDirty: joined !== doc.saved,
    original: pages[target].text,
    baseline: pages[target].text,
    current: pages[target].text,
  }
}

/**
 * Switches between WYSIWYG (paged) and source (whole text), keeping the reading
 * position: returns the new state and the scroll fraction to restore.
 */
export function switchMode(doc: DocState, mode: EditorMode, scroll: number): { doc: DocState; scroll: number } {
  const text = textToSave(doc)
  const offset = pageStart(doc.pages, doc.page) + Math.round(scroll * currentPageText(doc).length)
  const pages = mode === 'source' ? null : paginate(text)
  const page = pages ? pageAt(pages, offset) : 0
  const next: DocState = { ...doc, ...layout(text, mode, page), pagesDirty: text !== doc.saved }
  if (!pages) return { doc: next, scroll: text.length ? offset / text.length : 0 }
  const length = pages[page].text.length
  return { doc: next, scroll: length ? (offset - pageStart(pages, page)) / length : 0 }
}

/**
 * State after `text` (computed from `snapshot`) was written. Edits made while the
 * write was running stay pending because `current` is taken from `live`.
 */
export function saved(snapshot: DocState, live: DocState, path: string, text: string, format: TextFormat, hash: string): DocState {
  const pageText = currentPageText(snapshot)
  const pages = snapshot.pages.map((p, i) => (i === snapshot.page ? { ...p, text: pageText } : p))
  return {
    ...snapshot,
    path,
    format,
    hash,
    lossy: false,
    saved: text,
    pages,
    pagesDirty: false,
    original: pageText,
    baseline: snapshot.mode === 'source' ? pageText : snapshot.current,
    current: live.current,
    disk: 'ok',
  }
}

export function diskChanged(doc: DocState, exists: boolean): DocState {
  return { ...doc, disk: exists ? 'changed' : 'deleted' }
}

export function diskAcknowledged(doc: DocState): DocState {
  return doc.disk === 'changed' ? { ...doc, disk: 'ok' } : doc
}

export function isPristineUntitled(doc: DocState): boolean {
  return doc.path === null && !isDirty(doc) && doc.current.trim() === ''
}

export function displayName(doc: DocState): string {
  return doc.path ? basename(doc.path) : t().doc.untitled
}

export function windowTitle(doc: DocState): string {
  return `${isDirty(doc) ? '● ' : ''}${displayName(doc)} - mditor ${APP_VERSION}`
}

export function suggestedFileName(doc: DocState): string {
  if (doc.path) return basename(doc.path)
  const heading = /^#{1,6}\s+(.+)$/m.exec(doc.current)?.[1] ?? ''
  const safe = heading.replace(/[\\/:*?"<>|#[\]]/g, '').trim().slice(0, 60)
  return `${safe || t().doc.untitled}.md`
}
