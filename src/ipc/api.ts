import { invoke, convertFileSrc } from '@tauri-apps/api/core'
import { listen, type UnlistenFn } from '@tauri-apps/api/event'
import { getCurrentWebviewWindow } from '@tauri-apps/api/webviewWindow'
import { z } from 'zod'
import {
  associationSchema,
  dataLocationSchema,
  docChangedSchema,
  docPayloadSchema,
  settingsSchema,
  type AssociationStatus,
  type DataLocation,
  type DocChanged,
  type DocPayload,
  type Settings,
  type TextFormat,
} from './schemas'

const optionalPath = z.string().nullable()

export const api = {
  pickOpen: async (): Promise<string | null> => optionalPath.parse(await invoke('pick_open')),
  pickSave: async (suggested: string): Promise<string | null> =>
    optionalPath.parse(await invoke('pick_save', { suggested })),
  openDocument: async (path: string): Promise<DocPayload> =>
    docPayloadSchema.parse(await invoke('open_document', { path })),
  saveDocument: async (path: string, text: string, format: TextFormat, expectedHash: string | null): Promise<string> =>
    z.string().parse(await invoke('save_document', { path, text, format, expectedHash })),
  saveImage: async (docPath: string, data: string, ext: string, stamp: string): Promise<string> =>
    z.string().parse(await invoke('save_image', { docPath, data, ext, stamp })),
  readImage: async (docPath: string, imagePath: string): Promise<string> =>
    z.string().parse(await invoke('read_image', { docPath, imagePath })),
  openWindow: (path: string | null): Promise<void> => invoke('open_window', { path }),
  openLink: (base: string, href: string): Promise<void> => invoke('open_link', { base, href }),
  getSettings: async (): Promise<Settings> => settingsSchema.parse(await invoke('get_settings')),
  setSettings: (settings: Settings): Promise<void> => invoke('set_settings', { settings }),
  dataLocation: async (): Promise<DataLocation> => dataLocationSchema.parse(await invoke('data_location')),
  associationStatus: async (): Promise<AssociationStatus> =>
    associationSchema.parse(await invoke('association_status')),
  associationRegister: (): Promise<void> => invoke('association_register'),
  associationUnregister: (): Promise<void> => invoke('association_unregister'),
  fileUrl: (path: string): string => convertFileSrc(path),
}

/** Events addressed to this window only. */
export const events = {
  onDocChanged: (fn: (e: DocChanged) => void): Promise<UnlistenFn> =>
    getCurrentWebviewWindow().listen('doc-changed', (e) => fn(docChangedSchema.parse(e.payload))),
  onOpenFiles: (fn: (paths: string[]) => void): Promise<UnlistenFn> =>
    getCurrentWebviewWindow().listen('open-files', (e) => fn(z.array(z.string()).parse(e.payload))),
  onSettingsChanged: (fn: (s: Settings) => void): Promise<UnlistenFn> =>
    listen('settings-changed', (e) => fn(settingsSchema.parse(e.payload))),
}

/** The file this window was launched for (set by the Rust side before the page loads). */
export function launchFile(): string | null {
  const value: unknown = (window as unknown as { __MDITOR_LAUNCH__?: unknown }).__MDITOR_LAUNCH__
  return typeof value === 'string' ? value : null
}
