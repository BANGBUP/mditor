import type {
  AssociationStatus,
  DataLocation,
  DocChanged,
  DocPayload,
  Settings,
  TextFormat,
} from '../ipc/schemas'

export type Unlisten = () => void

/** Answer to the "save changes before closing?" prompt. */
export type SaveCloseChoice = 'save' | 'discard' | 'cancel'

/**
 * File and settings backend. The native build talks to Rust over Tauri IPC; the
 * web build uses the File System Access API (with download/`<input>` fallbacks)
 * and `localStorage`. The shape is identical so shared code never branches.
 */
export interface PlatformApi {
  /** `current` is the open document's path; the web picker starts in its folder. */
  pickOpen(current: string | null): Promise<string | null>
  /** `current` is the open document's path; the dialog starts in its folder. */
  pickSave(suggested: string, current: string | null): Promise<string | null>
  openDocument(path: string): Promise<DocPayload>
  saveDocument(path: string, text: string, format: TextFormat, expectedHash: string | null): Promise<string>
  saveImage(docPath: string, data: string, ext: string, stamp: string): Promise<string>
  readImage(docPath: string, imagePath: string): Promise<string>
  openWindow(path: string | null): Promise<void>
  openLink(base: string, href: string): Promise<void>
  getSettings(): Promise<Settings>
  setSettings(settings: Settings): Promise<void>
  dataLocation(): Promise<DataLocation>
  associationStatus(): Promise<AssociationStatus>
  associationRegister(): Promise<void>
  associationUnregister(): Promise<void>
  /** URL the webview should load for a resolved local image path. */
  fileUrl(path: string): string
}

/** Per-window events pushed from the backend. */
export interface PlatformEvents {
  onDocChanged(fn: (event: DocChanged) => void): Promise<Unlisten>
  onOpenFiles(fn: (paths: string[]) => void): Promise<Unlisten>
  onSettingsChanged(fn: (settings: Settings) => void): Promise<Unlisten>
}

/**
 * Guard for a close request. Native shows `confirm` (a real three-way dialog);
 * the web build can only drive the browser's built-in "unsaved changes" prompt,
 * which needs a synchronous `isDirty` read inside `beforeunload`.
 */
export interface CloseGuard {
  isDirty(): boolean
  confirm(): Promise<boolean>
}

/** Window chrome, dialogs and external navigation. */
export interface PlatformShell {
  confirm(text: string): Promise<boolean>
  confirmSaveClose(name: string): Promise<SaveCloseChoice>
  setTitle(title: string): Promise<void>
  close(): Promise<void>
  /** Registers the guard run before the window/tab closes. */
  onCloseRequested(guard: CloseGuard): Promise<void>
  openExternal(url: string): Promise<void>
}

/** What the running platform can do, so shared code can degrade gracefully. */
export interface PlatformCapabilities {
  /** Opening a second document spawns its own window (native) vs. one tab (web). */
  readonly multiWindow: boolean
  /** Can register as the handler for `.md` files. */
  readonly fileAssociation: boolean
  /** Pasted images are embedded inline (web) rather than written to disk (native),
   *  so no document path is needed before a paste. */
  readonly inlineImages: boolean
}

export interface Platform {
  readonly api: PlatformApi
  readonly events: PlatformEvents
  readonly shell: PlatformShell
  readonly capabilities: PlatformCapabilities
  /** The file this window was launched for, or null. */
  launchFile(): string | null
}
