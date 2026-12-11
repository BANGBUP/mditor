import '@milkdown/crepe/theme/common/style.css'
import '@milkdown/crepe/theme/frame.css'
import './styles/app.css'
import { api, capabilities, events, launchFile, shell } from './platform'
import { createController, type Controller } from './app/controller'
import { installKeymap, type KeyCommands } from './app/keymap'
import { installLinkHandler } from './app/links'
import { byId } from './ui/dom'
import { renderAppBar } from './ui/chrome'
import { openSettingsDialog } from './ui/settings-dialog'
import { createSymbolPalette } from './ui/symbol-palette'
import { createSumPopover } from './ui/sum-popover'
import { createConverter } from './ui/converter-dialog'
import { installTableMenu } from './ui/table-menu'
import type { TableSumOutcome } from './editor/table/outcome'
import { locale, t } from './i18n'

function commandsFor(app: () => Controller, settingsDialog: HTMLDialogElement): KeyCommands {
  return {
    newWindow: () => app().newWindow(),
    open: () => app().open(),
    save: () => app().save(),
    saveAs: () => app().saveAs(),
    toggleMode: () => app().toggleMode(),
    nextPage: () => app().nextPage(),
    prevPage: () => app().prevPage(),
    closeWindow: () => void shell.close(),
    settings: () =>
      void openSettingsDialog(settingsDialog, {
        getSettings: () => app().getSettings(),
        saveSettings: api.setSettings,
        location: () => app().getLocation(),
        fileAssociation: capabilities.fileAssociation,
        associationStatus: api.associationStatus,
        register: api.associationRegister,
        unregister: api.associationUnregister,
        onError: (m) => app().report(m),
      }),
  }
}

/** The "(…)" notes on what a sum skipped or assumed. */
function sumNotes(excluded: number, inferred: number, inserted = 0): string {
  const notes = [
    inserted > 0 && t().sum.rowsAdded(inserted),
    inferred > 0 && t().sum.inferred(inferred),
    excluded > 0 && t().sum.excluded(excluded),
  ].filter((note): note is string => Boolean(note))
  return notes.length > 0 ? t().sum.notes(notes) : ''
}

/** Reports the result of a table-sum outcome as a toast. */
function reportSum(app: () => Controller, outcome: TableSumOutcome): void {
  switch (outcome.kind) {
    case 'none':
      app().info(t().sum.noTable)
      return
    case 'empty':
      app().info(t().sum.noNumbers)
      return
    case 'placed':
      app().info(t().sum.placed(sumNotes(outcome.excluded, outcome.inferred, outcome.inserted)))
      return
    case 'appended':
      app().info(t().sum.appended(outcome.rows, sumNotes(outcome.excluded, outcome.inferred)))
      return
    case 'preview':
      return
  }
}

/** Runs the table sum command and surfaces the result (toast, or preview popover). */
function runTableSum(app: () => Controller, popover: ReturnType<typeof createSumPopover>): void {
  const outcome = app().tableSum()
  if (outcome.kind === 'preview') popover.show(outcome.column)
  else reportSum(app, outcome)
}

async function main(): Promise<void> {
  document.documentElement.lang = locale()
  let controller: Controller | null = null
  const app = () => {
    if (!controller) throw new Error(t().app.notReady)
    return controller
  }
  const commands = commandsFor(app, byId<HTMLDialogElement>('settings'))
  const appBar = byId('app-bar')
  const palette = createSymbolPalette((char) => app().insertText(char))
  document.body.append(palette.element)
  const sumPopover = createSumPopover(() => reportSum(app, app().tableAppendSummary()))
  document.body.append(sumPopover.element)
  const converter = createConverter()
  installTableMenu(byId('editor-host'), {
    sumKind: (kind) => reportSum(app, app().tableSumKind(kind)),
    appendSummary: () => reportSum(app, app().tableAppendSummary()),
    convert: () => converter.open(),
    edits: () => app().tableEdits(),
    edit: (edit) => app().tableEdit(edit),
    selectCellAt: (x, y) => app().selectCellAt(x, y),
  })
  renderAppBar(appBar, {
    ...commands,
    symbols: () => palette.toggle(),
    tableSum: () => runTableSum(app, sumPopover),
    convert: () => converter.open(),
  })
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

  await Promise.all([
    events.onDocChanged(controller.onDocChanged),
    events.onOpenFiles(controller.openFiles),
    events.onSettingsChanged((s) => void app().applySettings(s)),
    shell.onCloseRequested({ isDirty: () => app().isDirty(), confirm: () => app().confirmClose() }),
  ])
  await controller.init(launchFile())
}

main().catch((error: unknown) => {
  const box = document.getElementById('toast')
  if (box) {
    box.textContent = t().app.startFailed(error instanceof Error ? error.message : String(error))
    box.className = 'toast error'
    box.hidden = false
  }
})
