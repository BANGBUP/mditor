export interface KeyCommands {
  readonly newWindow: () => void
  readonly open: () => void
  readonly save: () => void
  readonly saveAs: () => void
  readonly toggleMode: () => void
  readonly settings: () => void
  readonly closeWindow: () => void
  readonly nextPage: () => void
  readonly prevPage: () => void
}

/** Maps a keyboard event to an app command name, or null. */
export function commandFor(e: Pick<KeyboardEvent, 'ctrlKey' | 'metaKey' | 'shiftKey' | 'altKey' | 'key'>): keyof KeyCommands | null {
  if (!(e.ctrlKey || e.metaKey) || e.altKey) return null
  const key = e.key.toLowerCase()
  if (key === 's') return e.shiftKey ? 'saveAs' : 'save'
  if (e.shiftKey) return null
  const map: Readonly<Record<string, keyof KeyCommands>> = {
    n: 'newWindow',
    o: 'open',
    '/': 'toggleMode',
    ',': 'settings',
    w: 'closeWindow',
    pagedown: 'nextPage',
    pageup: 'prevPage',
  }
  return map[key] ?? null
}

export function installKeymap(commands: KeyCommands): void {
  window.addEventListener(
    'keydown',
    (e) => {
      const name = commandFor(e)
      if (!name) return
      e.preventDefault()
      e.stopPropagation()
      commands[name]()
    },
    { capture: true },
  )
}
