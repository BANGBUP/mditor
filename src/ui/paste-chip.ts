import { h } from './dom'
import { t } from '../i18n'

/** How long the chip waits for a click before it goes away on its own. */
const LIFETIME_MS = 10_000

/** Keys that alone do not end the chip (pressed on their way to a shortcut). */
const MODIFIERS = new Set(['Shift', 'Control', 'Alt', 'Meta', 'CapsLock'])

/**
 * Shows a small one-action chip at a screen point (Word-style paste options).
 * It goes away on click, on typing, on a click elsewhere, on scroll or after a
 * few seconds. Returns a function that dismisses it.
 */
export function showPasteChip(at: { x: number; y: number }, label: string, action: () => void): () => void {
  const chip = h('button', { type: 'button', class: 'paste-chip', title: t().pasteChip.title },
    label,
  ) as HTMLButtonElement
  document.body.append(chip)
  const { width, height } = chip.getBoundingClientRect()
  chip.style.left = `${Math.max(4, Math.min(at.x, window.innerWidth - width - 4))}px`
  chip.style.top = `${Math.max(4, Math.min(at.y + 6, window.innerHeight - height - 4))}px`

  let done = false
  const dismiss = (): void => {
    if (done) return
    done = true
    window.clearTimeout(timer)
    window.cancelAnimationFrame(frame)
    document.removeEventListener('keydown', onKeyDown, true)
    document.removeEventListener('mousedown', onMouseDown, true)
    document.removeEventListener('scroll', dismiss, true)
    window.removeEventListener('blur', dismiss)
    chip.remove()
  }
  const onKeyDown = (event: KeyboardEvent): void => {
    if (!MODIFIERS.has(event.key)) dismiss()
  }
  const onMouseDown = (event: MouseEvent): void => {
    if (event.target instanceof Node && chip.contains(event.target)) {
      event.preventDefault() // keep the editor focused
      return
    }
    dismiss()
  }
  chip.addEventListener('click', () => {
    dismiss()
    action()
  })

  const timer = window.setTimeout(dismiss, LIFETIME_MS)
  document.addEventListener('keydown', onKeyDown, true)
  document.addEventListener('mousedown', onMouseDown, true)
  // The paste itself may have scrolled the page; that scroll event arrives a
  // frame later, so only scrolls after this frame close the chip.
  const frame = window.requestAnimationFrame(() => document.addEventListener('scroll', dismiss, true))
  window.addEventListener('blur', dismiss)
  return dismiss
}
