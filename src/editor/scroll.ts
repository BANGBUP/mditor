export function getScrollFraction(el: HTMLElement): number {
  const max = el.scrollHeight - el.clientHeight
  return max > 0 ? el.scrollTop / max : 0
}

export function setScrollFraction(el: HTMLElement, fraction: number): void {
  const max = el.scrollHeight - el.clientHeight
  el.scrollTop = Math.max(0, Math.min(1, fraction)) * max
}
