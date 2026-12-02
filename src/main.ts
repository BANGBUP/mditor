import '@milkdown/crepe/theme/common/style.css'
import '@milkdown/crepe/theme/frame.css'
import './styles/app.css'
import { getCurrentWindow } from '@tauri-apps/api/window'
import { api, events, launchFile } from './ipc/api'
import { createController, type Controller } from './app/controller'
import { installKeymap, type KeyCommands } from './app/keymap'
import { installLinkHandler } from './app/links'
import { byId } from './ui/dom'
import { renderAppBar } from './ui/chrome'
import { openSettingsDialog } from './ui/settings-dialog'
import { createSymbolPalette } from './ui/symbol-palette'

function commandsFor(app: () => Controller, settingsDialog: HTMLDialogElement): KeyCommands {
  const appWindow = getCurrentWindow()
  return {
    newWindow: () => app().newWindow(),
    open: () => app().open(),
    save: () => app().save(),
    saveAs: () => app().saveAs(),
    toggleMode: () => app().toggleMode(),
    nextPage: () => app().nextPage(),
    prevPage: () => app().prevPage(),
    closeWindow: () => void appWindow.close(),
    settings: () =>
      void openSettingsDialog(settingsDialog, {
        getSettings: () => app().getSettings(),
        saveSettings: api.setSettings,
        location: () => app().getLocation(),
        associationStatus: api.associationStatus,
        register: api.associationRegister,
        unregister: api.associationUnregister,
        onError: (m) => app().report(m),
      }),
  }
}

async function main(): Promise<void> {
  let controller: Controller | null = null
  const app = () => {
    if (!controller) throw new Error('아직 준비되지 않았습니다')
    return controller
  }
  const commands = commandsFor(app, byId<HTMLDialogElement>('settings'))
  const appBar = byId('app-bar')
  const palette = createSymbolPalette((char) => app().insertText(char))
  document.body.append(palette.element)
  renderAppBar(appBar, { ...commands, symbols: () => palette.toggle() })
  controller = createController({
    host: byId('editor-host'),
    appBar,
    pageNav: byId('page-nav'),
    statusBar: byId('status-bar'),
    banner: byId('banner'),
    toast: byId('toast'),
  })
  installKeymap(commands)
  installLinkHandler(byId('editor-host'), { docPath: controller.getDocPath, info: controller.info, report: controller.report })

  const appWindow = getCurrentWindow()
  await Promise.all([
    events.onDocChanged(controller.onDocChanged),
    events.onOpenFiles(controller.openFiles),
    events.onSettingsChanged((s) => void app().applySettings(s)),
    appWindow.onCloseRequested(async (event) => {
      event.preventDefault()
      if (await app().confirmClose()) await appWindow.destroy()
    }),
  ])
  await controller.init(launchFile())
}

main().catch((error: unknown) => {
  const box = document.getElementById('toast')
  if (box) {
    box.textContent = `시작 실패: ${error instanceof Error ? error.message : String(error)}`
    box.className = 'toast error'
    box.hidden = false
  }
})
