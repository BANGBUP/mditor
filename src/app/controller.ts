import { api, capabilities, shell } from '../platform'
import { DEFAULT_SETTINGS, toAppError, type DataLocation, type DocChanged, type DocPayload, type Settings } from '../ipc/schemas'
import * as D from '../state/document'
import type { EditorHandle } from '../editor/types'
import { createWysiwyg } from '../editor/wysiwyg'
import { createSource } from '../editor/source'
import { hideBanner, renderStatusBar, showBanner, toast, updateAppBar } from '../ui/chrome'
import { renderPageNav } from '../ui/page-nav'
import { t } from '../i18n'
import { documentImageResolver, imageUrl, selectionImageResolver, storeImage } from './images'
import { loadEffortConfig, loadSumKinds } from '../table/config'
import type { SummaryKind } from '../table/compute'
import type { TableSumOutcome } from '../editor/table/outcome'
import type { TableEdit } from '../editor/table/structure'

export interface ControllerDom {
  readonly host: HTMLElement
  readonly appBar: HTMLElement
  readonly pageNav: HTMLElement
  readonly statusBar: HTMLElement
  readonly banner: HTMLElement
  readonly toast: HTMLElement
}

const samePath = (a: string | null, b: string | null) => a !== null && b !== null && a.toLowerCase() === b.toLowerCase()

export function createController(dom: ControllerDom) {
  let doc: D.DocState = D.emptyDoc()
  let editor: EditorHandle | null = null
  let settings: Settings = DEFAULT_SETTINGS
  let location: DataLocation | null = null
  let lastTitle = ''
  let queue: Promise<unknown> = Promise.resolve()
  /** Incremented per editor instance so late callbacks from a destroyed editor are ignored. */
  let generation = 0

  const report = (error: unknown) => toast(dom.toast, toAppError(error).message, 'error')
  /** Runs document operations one at a time so editor swaps never overlap. */
  const serial = <T>(task: () => Promise<T>): Promise<T | undefined> => {
    const next = queue.then(task).catch((e) => {
      report(e)
      return undefined
    })
    queue = next
    return next
  }

  function render(): void {
    updateAppBar(dom.appBar, doc)
    renderPageNav(dom.pageNav, doc, (index) => void serial(() => goToPage(index)))
    renderStatusBar(dom.statusBar, doc, location)
    dom.host.classList.toggle('source-mode', doc.mode === 'source')
    const title = D.windowTitle(doc)
    if (title !== lastTitle) {
      lastTitle = title
      document.title = title
      shell.setTitle(title).catch(report)
    }
  }

  /** Change events are debounced by the editor; read the live text before acting on it. */
  function flush(): void {
    if (editor) doc = D.edited(doc, editor.getMarkdown())
  }

  /** Mounts an editor for `next`'s current page. */
  async function show(next: D.DocState, scroll = 0): Promise<void> {
    generation += 1
    const mine = generation
    const onChange = (markdown: string) => {
      if (mine !== generation) return
      doc = D.edited(doc, markdown)
      render()
    }
    if (editor) await editor.destroy()
    editor = null
    doc = next
    const root = document.createElement('div')
    root.className = doc.mode === 'source' ? 'source-root' : 'wysiwyg-root'
    dom.host.replaceChildren(root)
    const dark = settings.theme === 'dark'
    const markdown = D.editorInput(doc)
    editor =
      doc.mode === 'source'
        ? await createSource({ root, markdown, onChange, dark })
        : await createWysiwyg({
            root,
            markdown,
            onChange,
            dark,
            scroller: dom.host,
            resolveImage: (src) => imageUrl(doc.path, src, settings.remoteImages),
            uploadImage: (file) => storeImage(file, ensureSavedPath),
            wholeDoc: () => {
              flush()
              return D.textToSave(doc)
            },
            documentResolver: documentImageResolver(doc.path, settings.remoteImages),
            selectionResolver: selectionImageResolver(doc.path, settings.remoteImages),
            onError: report,
          })
    doc = D.sessionStarted(doc, editor.getMarkdown())
    editor.setScroll(scroll)
    editor.focus()
    render()
  }

  async function load(payload: DocPayload, scroll = 0, page = 0): Promise<void> {
    const mode = D.modeFor(payload.text, doc.path === null ? 'wysiwyg' : doc.mode)
    hideBanner(dom.banner)
    await show(D.loaded(payload, mode, page), scroll)
    if (payload.lossy) {
      showBanner(dom.banner, t().app.lossyBanner, [
        { label: t().common.ok, run: () => hideBanner(dom.banner) },
      ])
    } else if (mode === 'source' && payload.text.length > D.LARGE_DOCUMENT_CHARS) {
      toast(dom.toast, t().app.largeFileSource)
    }
  }

  async function writeTo(path: string): Promise<boolean> {
    flush()
    const snapshot = doc
    if (snapshot.lossy && !(await shell.confirm(t().app.confirmLossySave))) {
      return false
    }
    const text = D.textToSave(snapshot)
    let format = snapshot.format
    let expected = samePath(path, snapshot.path) ? snapshot.hash : null
    for (;;) {
      try {
        const hash = await api.saveDocument(path, text, format, expected)
        doc = D.saved(snapshot, doc, path, text, format, hash)
        hideBanner(dom.banner)
        render()
        return true
      } catch (error) {
        // The reason is worded here, not taken from the backend, so it follows the UI language.
        const { code } = toAppError(error)
        if (code === 'conflict' && (await shell.confirm(t().app.confirmOverwrite(t().platform.changedOnDisk)))) {
          expected = null
        } else if (code === 'unencodable' && (await shell.confirm(t().app.confirmUtf8(t().platform.unencodable(format.encoding))))) {
          format = { ...format, encoding: 'utf-8', bom: false }
        } else if (code === 'conflict' || code === 'unencodable') {
          return false
        } else {
          throw error
        }
      }
    }
  }

  async function saveAsInner(): Promise<boolean> {
    const path = await api.pickSave(D.suggestedFileName(doc), doc.path)
    return path ? writeTo(path) : false
  }

  async function saveInner(): Promise<boolean> {
    return doc.path ? writeTo(doc.path) : saveAsInner()
  }

  /** Used by image paste: an untitled document must get a path first. */
  async function ensureSavedPath(): Promise<string | null> {
    if (doc.path) return doc.path
    toast(dom.toast, t().app.imageNeedsSaveToast)
    return (await serial(saveAsInner)) ? doc.path : null
  }

  async function openPath(path: string): Promise<void> {
    if (samePath(doc.path, path)) return
    flush()
    if (!D.isPristineUntitled(doc)) {
      // Native spawns a second window; the single-tab web build loads in place
      // after guarding the current document's unsaved changes. (saveInner is
      // called directly: we already run inside the serial queue here.)
      if (capabilities.multiWindow) {
        await api.openWindow(path)
        return
      }
      if (D.isDirty(doc)) {
        const choice = await shell.confirmSaveClose(D.displayName(doc))
        if (choice === 'cancel') return
        if (choice === 'save' && !(await saveInner())) return
      }
    }
    try {
      await load(await api.openDocument(path))
    } catch (error) {
      // Already open elsewhere: Rust focused that window.
      if (toAppError(error).code !== 'already_open') throw error
    }
  }

  async function goToPage(index: number): Promise<void> {
    if (index === doc.page) return
    flush()
    await show(D.goToPage(doc, index), 0)
  }

  function showConflictBanner(): void {
    doc = D.diskChanged(doc, true)
    render()
    showBanner(dom.banner, t().app.conflictBanner, [
      { label: t().app.reloadFromDisk, run: () => void serial(() => reload(true)) },
      {
        label: t().app.keepMine,
        run: () => {
          doc = D.diskAcknowledged(doc)
          hideBanner(dom.banner)
          render()
        },
      },
    ])
  }

  /** Re-reads the file. Without `discard`, edits made meanwhile win and the user is asked. */
  async function reload(discard: boolean): Promise<void> {
    if (!doc.path) return
    const scroll = editor?.getScroll() ?? 0
    const payload = await api.openDocument(doc.path)
    flush()
    if (!discard && D.isEdited(doc)) {
      showConflictBanner()
      return
    }
    await load(payload, scroll, doc.page)
    if (!discard) toast(dom.toast, t().app.reloaded)
  }

  function onDocChanged(event: DocChanged): void {
    if (!samePath(doc.path, event.path)) return
    flush()
    if (!event.exists) {
      doc = D.diskChanged(doc, false)
      render()
      showBanner(dom.banner, t().app.deletedBanner, [
        { label: t().common.ok, run: () => hideBanner(dom.banner) },
      ])
      return
    }
    if (D.isEdited(doc)) showConflictBanner()
    else void serial(() => reload(false))
  }

  async function confirmClose(): Promise<boolean> {
    flush()
    if (!D.isDirty(doc)) return true
    const choice = await shell.confirmSaveClose(D.displayName(doc))
    if (choice === 'save') return (await serial(saveInner)) === true
    return choice === 'discard'
  }

  async function applySettings(next: Settings): Promise<void> {
    const needsRemount = next.theme !== settings.theme || next.remoteImages !== settings.remoteImages
    settings = next
    document.documentElement.dataset.theme = next.theme
    if (!needsRemount || !editor) return
    await serial(async () => {
      flush()
      const scroll = editor?.getScroll() ?? 0
      await show(D.goToPage(doc, doc.page), scroll)
    })
  }

  /** Runs a table-sum action on the live editor, reporting any failure. */
  const runSum = (action: (e: EditorHandle) => TableSumOutcome): TableSumOutcome => {
    try {
      return editor ? action(editor) : { kind: 'none' }
    } catch (error) {
      report(error)
      return { kind: 'none' }
    }
  }

  return {
    async init(launch: string | null): Promise<void> {
      ;[settings, location] = await Promise.all([api.getSettings(), api.dataLocation()])
      document.documentElement.dataset.theme = settings.theme
      await serial(async () => {
        try {
          if (launch) {
            await load(await api.openDocument(launch))
            return
          }
        } catch (error) {
          report(error)
        }
        await show(D.emptyDoc())
      })
    },
    newWindow: () => void api.openWindow(null).catch(report),
    open: () =>
      void serial(async () => {
        const path = await api.pickOpen(doc.path)
        if (path) await openPath(path)
      }),
    openFiles: (paths: readonly string[]) =>
      void serial(async () => {
        for (const path of paths) await openPath(path)
      }),
    save: () => void serial(saveInner),
    saveAs: () => void serial(saveAsInner),
    toggleMode: () =>
      void serial(async () => {
        flush()
        const switched = D.switchMode(doc, doc.mode === 'source' ? 'wysiwyg' : 'source', editor?.getScroll() ?? 0)
        await show(switched.doc, switched.scroll)
      }),
    nextPage: () => void serial(() => goToPage(Math.min(doc.page + 1, doc.pages.length - 1))),
    prevPage: () => void serial(() => goToPage(Math.max(doc.page - 1, 0))),
    onDocChanged,
    confirmClose,
    isDirty: (): boolean => {
      flush()
      return D.isDirty(doc)
    },
    applySettings,
    insertText: (text: string) => {
      try {
        editor?.insertText(text)
      } catch (error) {
        report(error)
      }
    },
    /** ∑ button: the kinds enabled in settings (합계 only by default). */
    tableSum: (): TableSumOutcome => runSum((e) => e.tableSum(loadEffortConfig(), loadSumKinds(), 'preview')),
    /** Context menu: one chosen kind; a lone filled cell gets a summary row. */
    tableSumKind: (kind: SummaryKind): TableSumOutcome =>
      runSum((e) => e.tableSum(loadEffortConfig(), [kind], 'append')),
    /** Whole-table summary rows; the enabled kinds unless given. */
    tableAppendSummary: (kinds?: readonly SummaryKind[]): TableSumOutcome =>
      runSum((e) => e.tableAppendSummary(loadEffortConfig(), kinds ?? loadSumKinds())),
    /** Row/column edits allowed where the caret/selection is. */
    tableEdits: (): ReadonlySet<TableEdit> => editor?.tableEdits() ?? new Set(),
    tableEdit: (edit: TableEdit): void => {
      try {
        if (editor && !editor.tableEdit(edit)) toast(dom.toast, t().app.tableEditNotAllowed)
      } catch (error) {
        report(error)
      }
    },
    selectCellAt: (x: number, y: number): void => {
      try {
        editor?.selectCellAt(x, y)
      } catch (error) {
        report(error)
      }
    },
    getSettings: () => settings,
    getLocation: () => location,
    getDocPath: () => doc.path,
    report,
    info: (text: string) => toast(dom.toast, text),
  }
}

export type Controller = ReturnType<typeof createController>
