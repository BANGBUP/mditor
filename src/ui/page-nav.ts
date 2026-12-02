import { h } from './dom'
import type { DocState } from '../state/document'

let renderedFor: readonly unknown[] | null = null
let renderedPage = -1

/** ◀ [3 / 12 · 섹션 제목 ▾] ▶ — only shown for documents split into virtual pages. */
export function renderPageNav(container: HTMLElement, doc: DocState, goTo: (index: number) => void): void {
  const count = doc.pages.length
  container.hidden = count <= 1 || doc.mode === 'source'
  if (container.hidden) return
  if (renderedFor === doc.pages && renderedPage === doc.page) return
  renderedFor = doc.pages
  renderedPage = doc.page

  const select = h('select', { title: '페이지 이동 (Ctrl+PageUp / Ctrl+PageDown)', onchange: (e: Event) => goTo(Number((e.target as HTMLSelectElement).value)) })
  doc.pages.forEach((page, i) => {
    const option = h('option', { value: String(i) }, `${i + 1} / ${count} · ${page.title}`)
    option.selected = i === doc.page
    select.append(option)
  })
  const prev = h('button', { type: 'button', class: 'bar-btn', title: '이전 페이지 (Ctrl+PageUp)', onclick: () => goTo(doc.page - 1) }, '◀')
  const next = h('button', { type: 'button', class: 'bar-btn', title: '다음 페이지 (Ctrl+PageDown)', onclick: () => goTo(doc.page + 1) }, '▶')
  prev.disabled = doc.page === 0
  next.disabled = doc.page === count - 1
  container.replaceChildren(prev, select, next)
}
