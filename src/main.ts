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
    inserted > 0 && `행 ${inserted}개 추가`,
    inferred > 0 && `단위 없는 ${inferred}칸은 열 단위로 계산`,
    excluded > 0 && `숫자 아닌 ${excluded}칸 제외`,
  ].filter(Boolean)
  return notes.length > 0 ? ` (${notes.join(', ')})` : ''
}

/** Reports the result of a table-sum outcome as a toast. */
function reportSum(app: () => Controller, outcome: TableSumOutcome): void {
  switch (outcome.kind) {
    case 'none':
      app().info('표 안에 커서를 두거나 셀을 드래그해 선택한 뒤 실행하세요')
      return
    case 'empty':
      app().info('계산할 숫자를 찾지 못했습니다')
      return
    case 'placed':
      app().info(`계산 결과를 넣었습니다${sumNotes(outcome.excluded, outcome.inferred, outcome.inserted)}`)
      return
    case 'appended':
      app().info(`표 아래 요약 ${outcome.rows}행을 넣었습니다${sumNotes(outcome.excluded, outcome.inferred)}`)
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
  let controller: Controller | null = null
  const app = () => {
    if (!controller) throw new Error('아직 준비되지 않았습니다')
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
    box.textContent = `시작 실패: ${error instanceof Error ? error.message : String(error)}`
    box.className = 'toast error'
    box.hidden = false
  }
})
