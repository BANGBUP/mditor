import { t } from '../i18n'

function setTitle(el: Element, title: string): void {
  if (el.getAttribute('title') !== title) el.setAttribute('title', title)
}

/**
 * Milkdown renders its toolbars as icon-only buttons with no hover text. This
 * labels them in the UI language: the top bar by position (only when the button count
 * matches, so a Crepe change can't mislabel), the selection toolbar by its
 * aria-label, plus the block add/drag handles.
 */
export function applyTooltips(root: ParentNode): void {
  const text = t().editor
  const items = root.querySelectorAll('.top-bar-inner .top-bar-item')
  if (items.length === text.topBar.length) {
    items.forEach((el, i) => setTitle(el, text.topBar[i]))
  }
  const heading = root.querySelector('.top-bar-heading-button')
  if (heading) setTitle(heading, text.headingButton)
  root.querySelectorAll('.milkdown-toolbar .toolbar-item').forEach((el) => {
    const title = text.selection[el.getAttribute('aria-label') ?? '']
    if (title) setTitle(el, title)
  })
  root.querySelectorAll('.line-handle .add-button').forEach((el) => setTitle(el, text.addBlock))
  root.querySelectorAll('.operation-item').forEach((el) => setTitle(el, text.blockMenu))
}

/**
 * Keeps toolbar tooltips applied as Milkdown re-renders and as hover handles
 * appear. Returns a teardown that stops observing.
 */
export function installTooltips(root: HTMLElement): () => void {
  applyTooltips(root)
  const observer = new MutationObserver(() => applyTooltips(root))
  observer.observe(root, { childList: true, subtree: true })
  return () => observer.disconnect()
}
