import rehypeParse from 'rehype-parse'
import rehypeRemark from 'rehype-remark'
import remarkGfm from 'remark-gfm'
import remarkStringify from 'remark-stringify'
import { unified } from 'unified'

// Parses pasted HTML (e.g. copied from Confluence) and serialises it to GFM
// markdown. rehype-parse never executes scripts, and unknown wrappers collapse
// to their text content, so messy rich-text pastes become clean markdown.
const processor = unified()
  .use(rehypeParse, { fragment: true })
  .use(rehypeRemark)
  .use(remarkGfm, { tablePipeAlign: false })
  .use(remarkStringify, { bullet: '-', fences: true, rule: '-' })

export function htmlToMarkdown(html: string): string {
  if (html.trim() === '') return ''
  return String(processor.processSync(html)).trim()
}

const BLOCK = /<(?:table|thead|tbody|tr|t[hd]|ul|ol|li|h[1-6]|pre|blockquote|hr|img)\b/i

/** True when the HTML has block structure worth converting (table, list,
 *  heading…), so a plain text/URL paste is left as-is. */
export function looksStructured(html: string): boolean {
  return BLOCK.test(html)
}
