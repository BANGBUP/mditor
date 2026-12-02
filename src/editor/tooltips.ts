/** Korean titles for the always-visible top toolbar, in Crepe's button order. */
const TOP_BAR_TITLES: readonly string[] = [
  '굵게 (Ctrl+B)',
  '기울임 (Ctrl+I)',
  '취소선',
  '인라인 코드',
  '글머리 목록',
  '번호 목록',
  '체크리스트',
  '링크',
  '이미지',
  '표',
  '코드 블록',
  '수식',
  '인용',
  '구분선',
]

/** Korean titles for the floating selection toolbar, keyed by its English aria-label. */
const SELECTION_TITLES: Readonly<Record<string, string>> = {
  Bold: '굵게 (Ctrl+B)',
  Italic: '기울임 (Ctrl+I)',
  Strikethrough: '취소선',
  'Inline code': '인라인 코드',
  'Inline math': '인라인 수식',
  Link: '링크',
}

function setTitle(el: Element, title: string): void {
  if (el.getAttribute('title') !== title) el.setAttribute('title', title)
}

/**
 * Milkdown renders its toolbars as icon-only buttons with no hover text. This
 * labels them in Korean: the top bar by position (only when the button count
 * matches, so a Crepe change can't mislabel), the selection toolbar by its
 * aria-label, plus the block add/drag handles.
 */
export function applyTooltips(root: ParentNode): void {
  const items = root.querySelectorAll('.top-bar-inner .top-bar-item')
  if (items.length === TOP_BAR_TITLES.length) {
    items.forEach((el, i) => setTitle(el, TOP_BAR_TITLES[i]))
  }
  const heading = root.querySelector('.top-bar-heading-button')
  if (heading) setTitle(heading, '글 종류 바꾸기 (본문·제목)')
  root.querySelectorAll('.milkdown-toolbar .toolbar-item').forEach((el) => {
    const ko = SELECTION_TITLES[el.getAttribute('aria-label') ?? '']
    if (ko) setTitle(el, ko)
  })
  root.querySelectorAll('.line-handle .add-button').forEach((el) => setTitle(el, '여기에 새 블록 추가'))
  root.querySelectorAll('.operation-item').forEach((el) => setTitle(el, '블록 이동·삭제 메뉴'))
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
