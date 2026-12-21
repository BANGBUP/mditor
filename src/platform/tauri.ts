import { invoke, convertFileSrc } from '@tauri-apps/api/core'
import { listen } from '@tauri-apps/api/event'
import { getCurrentWebviewWindow } from '@tauri-apps/api/webviewWindow'
import { getCurrentWindow } from '@tauri-apps/api/window'
import { message } from '@tauri-apps/plugin-dialog'
import { openUrl } from '@tauri-apps/plugin-opener'
import { z } from 'zod'
import {
  associationSchema,
  dataLocationSchema,
  docChangedSchema,
  docPayloadSchema,
  settingsSchema,
  type DocPayload,
  type Settings,
  type TextFormat,
} from '../ipc/schemas'
import { t } from '../i18n'
import type { CloseGuard, Platform, PlatformApi, PlatformEvents, PlatformShell, SaveCloseChoice, Unlisten } from './types'

const optionalPath = z.string().nullable()

const api: PlatformApi = {
  pickOpen: async () => optionalPath.parse(await invoke('pick_open')),
  pickSave: async (suggested, current) => optionalPath.parse(await invoke('pick_save', { suggested, current })),
  openDocument: async (path): Promise<DocPayload> => docPayloadSchema.parse(await invoke('open_document', { path })),
  saveDocument: async (path, text, format: TextFormat, expectedHash) =>
    z.string().parse(await invoke('save_document', { path, text, format, expectedHash })),
  saveImage: async (docPath, data, ext, stamp) =>
    z.string().parse(await invoke('save_image', { docPath, data, ext, stamp })),
  readImage: async (docPath, imagePath) => z.string().parse(await invoke('read_image', { docPath, imagePath })),
  openWindow: (path) => invoke('open_window', { path }),
  openLink: (base, href) => invoke('open_link', { base, href }),
  getSettings: async (): Promise<Settings> => settingsSchema.parse(await invoke('get_settings')),
  setSettings: (settings) => invoke('set_settings', { settings }),
  dataLocation: async () => dataLocationSchema.parse(await invoke('data_location')),
  associationStatus: async () => associationSchema.parse(await invoke('association_status')),
  associationRegister: () => invoke('association_register'),
  associationUnregister: () => invoke('association_unregister'),
  fileUrl: (path) => convertFileSrc(path),
}

const events: PlatformEvents = {
  onDocChanged: (fn): Promise<Unlisten> =>
    getCurrentWebviewWindow().listen('doc-changed', (e) => fn(docChangedSchema.parse(e.payload))),
  onOpenFiles: (fn): Promise<Unlisten> =>
    getCurrentWebviewWindow().listen('open-files', (e) => fn(z.array(z.string()).parse(e.payload))),
  onSettingsChanged: (fn): Promise<Unlisten> =>
    listen('settings-changed', (e) => fn(settingsSchema.parse(e.payload))),
}

async function confirmSaveClose(name: string): Promise<SaveCloseChoice> {
  const text = t().platform
  const answer = await message(text.confirmSaveChanges(name), {
    title: 'mditor',
    kind: 'warning',
    buttons: { yes: text.save, no: text.dontSave, cancel: text.cancel },
  })
  if (answer === 'Yes' || answer === text.save) return 'save'
  if (answer === 'No' || answer === text.dontSave) return 'discard'
  return 'cancel'
}

const shell: PlatformShell = {
  confirm: async (text) =>
    (await message(text, { title: 'mditor', kind: 'warning', buttons: 'OkCancel' })) === 'Ok',
  confirmSaveClose,
  setTitle: (title) => getCurrentWindow().setTitle(title),
  close: () => getCurrentWindow().close(),
  onCloseRequested: async (guard: CloseGuard) => {
    const win = getCurrentWindow()
    await win.onCloseRequested(async (event) => {
      event.preventDefault()
      if (await guard.confirm()) await win.destroy()
    })
  },
  openExternal: (url) => openUrl(url),
}

function launchFile(): string | null {
  const value: unknown = (window as unknown as { __MDITOR_LAUNCH__?: unknown }).__MDITOR_LAUNCH__
  return typeof value === 'string' ? value : null
}

export const platform: Platform = {
  api,
  events,
  shell,
  capabilities: { multiWindow: true, fileAssociation: true, inlineImages: false },
  launchFile,
}
