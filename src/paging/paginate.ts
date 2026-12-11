import { splitFrontmatter } from '../preserve/frontmatter'
import { t } from '../i18n'

/** Documents longer than this are shown one virtual page at a time. */
export const PAGING_THRESHOLD = 120_000
/** Target page size in characters; pages break at top-level block boundaries. */
export const PAGE_TARGET = 60_000

export interface PageInfo {
  /** Exact source text of the page; `pages.join('')` is the whole document. */
  readonly text: string
  /** First heading on the page, for navigation. */
  readonly title: string
}

const FENCE = /^ {0,3}(`{3,}|~{3,})/
const ATX_HEADING = /^#{1,6}(?:[ \t]|$)/
/** A line that starts a new top-level paragraph after a blank line (not a list, quote, table, indent…). */
const PLAIN_START = /^(?![ \t]|[-+*][ \t]|\d{1,9}[.)][ \t]|>|\||<|\[[^\]]*\]:)\S/
const DEFINITION = /^ {0,3}\[[^\]]+\]:[ \t]*\S/

interface Line {
  readonly start: number
  readonly text: string
  /** Inside a fenced code block or HTML comment. */
  readonly literal: boolean
}

/**
 * Linear scan of the document's lines, tracking fenced code blocks and HTML comments.
 * (A full markdown parse is far too slow for multi-megabyte files.)
 */
function scanLines(text: string, from: number): Line[] {
  const lines: Line[] = []
  let fence: string | null = null
  let comment = false
  let pos = from
  while (pos < text.length) {
    const end = text.indexOf('\n', pos)
    const stop = end === -1 ? text.length : end
    const line = text.slice(pos, stop)
    const literalBefore = fence !== null || comment
    const fenceMatch = FENCE.exec(line)
    if (fence !== null) {
      if (fenceMatch && fenceMatch[1][0] === fence[0] && fenceMatch[1].length >= fence.length && line.trim() === fenceMatch[1].trim()) fence = null
    } else if (comment) {
      if (line.includes('-->')) comment = false
    } else if (fenceMatch) {
      fence = fenceMatch[1]
    } else if (/^ {0,3}<!--/.test(line) && !line.includes('-->')) {
      comment = true
    }
    lines.push({ start: pos, text: line, literal: literalBefore || fenceMatch !== null })
    pos = stop + 1
  }
  return lines
}

/**
 * Cuts a document into virtual pages without changing a single character.
 * Breaks before a heading once a page is reasonably full, or before a new
 * top-level paragraph when no heading comes for a long time.
 */
export function paginate(text: string, target = PAGE_TARGET, threshold = PAGING_THRESHOLD): PageInfo[] {
  if (text.length <= threshold) return [{ text, title: titleOf(text) }]
  const lines = scanLines(text, splitFrontmatter(text).frontmatter.length)
  const cuts: number[] = [0]
  for (let i = 1; i < lines.length; i++) {
    const line = lines[i]
    if (line.literal || lines[i - 1].text.trim() !== '') continue
    const size = line.start - cuts[cuts.length - 1]
    const heading = ATX_HEADING.test(line.text)
    if ((heading && size >= target * 0.6) || (PLAIN_START.test(line.text) && size >= target * 1.5)) cuts.push(line.start)
  }
  cuts.push(text.length)

  return cuts.slice(0, -1).map((start, i) => {
    const pageText = text.slice(start, cuts[i + 1])
    return { text: pageText, title: titleOf(pageText) || t().doc.page(i + 1) }
  })
}

function titleOf(text: string): string {
  const head = text.slice(0, 20_000)
  const match = /^#{1,6}[ \t]+(.+?)[ \t#]*$/m.exec(head) ?? /^(.+)\n[=-]{3,}[ \t]*$/m.exec(head)
  return match ? match[1].trim().slice(0, 60) : ''
}

/** All link reference definitions of a document, so each page can resolve them. */
export function referenceDefinitions(text: string): string {
  return scanLines(text, splitFrontmatter(text).frontmatter.length)
    .filter((line) => !line.literal && DEFINITION.test(line.text))
    .map((line) => line.text)
    .join('\n')
}

/**
 * Keeps the newlines that separated a page from the next one, so an edited page
 * can never run into the following page's first block.
 */
export function keepPageEnding(edited: string, original: string): string {
  if (edited === original || edited === '') return edited
  const ending = /\n*$/.exec(original)?.[0] ?? ''
  return edited.replace(/\n*$/, '') + ending
}

/** Index of the page containing the character offset. */
export function pageAt(pages: readonly PageInfo[], offset: number): number {
  let start = 0
  for (let i = 0; i < pages.length; i++) {
    start += pages[i].text.length
    if (offset < start) return i
  }
  return Math.max(0, pages.length - 1)
}

export function pageStart(pages: readonly PageInfo[], index: number): number {
  return pages.slice(0, index).reduce((sum, p) => sum + p.text.length, 0)
}
