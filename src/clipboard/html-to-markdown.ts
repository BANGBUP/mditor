import rehypeParse from 'rehype-parse'
import rehypeRemark from 'rehype-remark'
import remarkGfm from 'remark-gfm'
import remarkStringify from 'remark-stringify'
import { unified } from 'unified'
import { normalizeTables } from './normalize-tables'
import { breakHandler } from '../editor/table/cell-breaks'

// Parses pasted HTML (e.g. copied from Confluence) and serialises it to GFM
// markdown. rehype-parse never executes scripts, and unknown wrappers collapse
// to their text content, so messy rich-text pastes become clean markdown.
const processor = unified()
  .use(rehypeParse, { fragment: true })
  .use(rehypeRemark)
  .use(remarkGfm, { tablePipeAlign: false })
  // A line break inside a table cell is written as `<br>` (the editor reads it back as a break).
  .use(remarkStringify, { bullet: '-', fences: true, rule: '-', handlers: { break: breakHandler } })

export function htmlToMarkdown(html: string): string {
  if (html.trim() === '') return ''
  try {
    // Merged cells and multi-line cells are flattened to a rectangular grid
    // first, so the GFM table keeps its columns aligned instead of drifting.
    return String(processor.processSync(normalizeTables(html))).trim()
  } catch {
    // A conversion failure on malformed HTML returns '' so the caller falls back
    // to the editor's native paste instead of throwing out of the paste handler.
    return ''
  }
}

const BLOCK = /<(?:table|thead|tbody|tr|t[hd]|ul|ol|li|h[1-6]|pre|blockquote|hr|img)\b/i

/** True when the HTML has block structure worth converting (table, list,
 *  heading…), so a plain text/URL paste is left as-is. */
export function looksStructured(html: string): boolean {
  return BLOCK.test(html)
}
