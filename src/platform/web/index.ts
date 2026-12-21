import {
  associationSchema,
  dataLocationSchema,
  settingsSchema,
  DEFAULT_SETTINGS,
  type DocPayload,
  type Settings,
  type TextFormat,
} from '../../ipc/schemas'
import { basename, mimeForExtension } from '../../media/image-src'
import type {
  CloseGuard,
  Platform,
  PlatformApi,
  PlatformEvents,
  PlatformShell,
  SaveCloseChoice,
  Unlisten,
} from '../types'
import { detectFormat, encodeDocument, hashBytes } from './decode'
import { createRegistry, type StoredFile } from './handles'
import { pickerStart } from './picker-start'
import { t } from '../../i18n'

/** Minimal slice of the File System Access API we rely on. */
interface FsWindow extends Window {
  showOpenFilePicker?: (options?: unknown) => Promise<FileSystemFileHandle[]>
  showSaveFilePicker?: (options?: unknown) => Promise<FileSystemFileHandle>
}

const win = window as FsWindow
const hasFsAccess = typeof win.showOpenFilePicker === 'function' && typeof win.showSaveFilePicker === 'function'
const registry = createRegistry()
const SETTINGS_KEY = 'mditor.settings'
const MAX_INLINE_IMAGE_BYTES = 32 * 1024 * 1024
/** Same-tab settings subscribers: the `storage` event never fires in the tab
 *  that wrote the value, so we notify these directly from `setSettings`. */
const settingsListeners = new Set<(settings: Settings) => void>()
let closeGuardInstalled = false

const markdownTypes = () => [
  { description: t().platform.markdownFiles, accept: { 'text/markdown': ['.md', '.markdown'], 'text/plain': ['.txt'] } },
]

const unsupported = (message: string) => ({ code: 'unsupported', message })

/** Picker start options for the document at `current` (a registry path). */
function startFor(current: string | null) {
  return pickerStart(current ? registry.get(current)?.handle : null)
}

function isAbort(error: unknown): boolean {
  return error instanceof DOMException && error.name === 'AbortError'
}

async function bytesOf(entry: StoredFile): Promise<Uint8Array> {
  const file = entry.handle ? await entry.handle.getFile() : entry.file
  if (!file) throw unsupported(t().platform.cannotRead)
  return new Uint8Array(await file.arrayBuffer())
}

/** Opens a file via a transient `<input type=file>` when the picker API is absent. */
function pickViaInput(): Promise<File | null> {
  return new Promise((resolve) => {
    const input = document.createElement('input')
    input.type = 'file'
    input.accept = '.md,.markdown,.txt,text/markdown,text/plain'
    input.addEventListener('change', () => resolve(input.files?.[0] ?? null), { once: true })
    // A cancelled dialog fires no event in some browsers; resolve on window refocus.
    window.addEventListener('focus', () => setTimeout(() => resolve(input.files?.[0] ?? null), 300), { once: true })
    input.click()
  })
}

/** Saves bytes by offering them as a download (fallback with no writable handle). */
function downloadBytes(name: string, bytes: Uint8Array): void {
  const blob = new Blob([bytes as unknown as BlobPart], { type: 'text/markdown' })
  const url = URL.createObjectURL(blob)
  const anchor = document.createElement('a')
  anchor.href = url
  anchor.download = name
  anchor.click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

const api: PlatformApi = {
  async pickOpen(current) {
    if (hasFsAccess) {
      try {
        const [handle] = await win.showOpenFilePicker!({ types: markdownTypes(), multiple: false, ...startFor(current) })
        if (!handle) return null
        return registry.put({ name: handle.name, handle, file: await handle.getFile() })
      } catch (error) {
        if (isAbort(error)) return null
        throw error
      }
    }
    const file = await pickViaInput()
    return file ? registry.put({ name: file.name, handle: null, file }) : null
  },

  async pickSave(suggested, current) {
    if (hasFsAccess) {
      try {
        const handle = await win.showSaveFilePicker!({ suggestedName: suggested, types: markdownTypes(), ...startFor(current) })
        return registry.put({ name: handle.name, handle, file: null })
      } catch (error) {
        if (isAbort(error)) return null
        throw error
      }
    }
    return registry.reserve(suggested)
  },

  async openDocument(path): Promise<DocPayload> {
    const entry = registry.get(path)
    if (!entry) throw unsupported(t().platform.docNotFound)
    const bytes = await bytesOf(entry)
    const decoded = detectFormat(bytes)
    return { path, text: decoded.text, format: decoded.format, hash: await hashBytes(bytes), lossy: decoded.lossy }
  },

  async saveDocument(path, text, format: TextFormat, expectedHash) {
    const entry = registry.get(path)
    const bytes = encodeDocument(text, format)
    if (entry?.handle) {
      if (expectedHash !== null) {
        const current = await hashBytes(await bytesOf(entry))
        if (current !== expectedHash) throw { code: 'conflict', message: t().platform.changedOnDisk }
      }
      const writable = await entry.handle.createWritable()
      await writable.write(bytes as unknown as ArrayBuffer)
      await writable.close()
    } else {
      downloadBytes(basename(path), bytes)
    }
    return hashBytes(bytes)
  },

  // Pasted/dropped images are embedded inline so the single document stays self-contained.
  async saveImage(_docPath, data, ext) {
    // base64 expands bytes by 4/3; reject oversize before building the data URI.
    if (data.length * 0.75 > MAX_INLINE_IMAGE_BYTES) {
      throw unsupported(t().platform.imageTooLarge)
    }
    const mime = mimeForExtension(ext) ?? 'image/png'
    return `data:${mime};base64,${data}`
  },

  readImage() {
    return Promise.reject(unsupported(t().platform.webNoLocalImages))
  },

  async openWindow() {
    window.open(window.location.href, '_blank', 'noopener')
  },

  openLink() {
    return Promise.reject(unsupported(t().platform.webNoFileLinks))
  },

  async getSettings(): Promise<Settings> {
    try {
      const raw = localStorage.getItem(SETTINGS_KEY)
      return raw ? settingsSchema.parse(JSON.parse(raw)) : DEFAULT_SETTINGS
    } catch {
      return DEFAULT_SETTINGS
    }
  },

  async setSettings(settings) {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings))
    // localStorage's `storage` event skips the writing tab, so notify in-tab here.
    for (const fn of settingsListeners) fn(settings)
  },

  async dataLocation() {
    // `portable` only drives a desktop-only status warning; keep it quiet on web.
    return dataLocationSchema.parse({ dir: t().platform.browserStorage, portable: true })
  },

  async associationStatus() {
    return associationSchema.parse('none')
  },

  associationRegister() {
    return Promise.reject(unsupported(t().platform.webNoAssociation))
  },

  associationUnregister() {
    return Promise.reject(unsupported(t().platform.webNoAssociation))
  },

  fileUrl() {
    // No OS paths in the browser: local-path images cannot be loaded here.
    return ''
  },
}

const events: PlatformEvents = {
  onDocChanged: (): Promise<Unlisten> => Promise.resolve(() => {}),
  onOpenFiles: (): Promise<Unlisten> => Promise.resolve(() => {}),
  onSettingsChanged: (fn): Promise<Unlisten> => {
    settingsListeners.add(fn)
    const listener = (event: StorageEvent): void => {
      if (event.key !== SETTINGS_KEY || event.newValue === null) return
      try {
        const parsed = settingsSchema.safeParse(JSON.parse(event.newValue))
        if (parsed.success) fn(parsed.data)
      } catch {
        // Ignore a corrupt value written by another tab.
      }
    }
    window.addEventListener('storage', listener)
    return Promise.resolve(() => {
      settingsListeners.delete(fn)
      window.removeEventListener('storage', listener)
    })
  },
}

const shell: PlatformShell = {
  async confirm(text) {
    return window.confirm(text)
  },
  async confirmSaveClose(name): Promise<SaveCloseChoice> {
    // The browser offers only OK/Cancel, so never discard silently: OK saves.
    return window.confirm(t().platform.webConfirmSaveClose(name)) ? 'save' : 'cancel'
  },
  async setTitle(title) {
    document.title = title
  },
  async close() {
    window.close()
  },
  async onCloseRequested(guard: CloseGuard) {
    if (closeGuardInstalled) return
    closeGuardInstalled = true
    window.addEventListener('beforeunload', (event) => {
      if (!guard.isDirty()) return
      event.preventDefault()
      event.returnValue = ''
    })
  },
  async openExternal(url) {
    window.open(url, '_blank', 'noopener,noreferrer')
  },
}

export const platform: Platform = {
  api,
  events,
  shell,
  capabilities: { multiWindow: false, fileAssociation: false, inlineImages: true },
  launchFile: () => null,
}
