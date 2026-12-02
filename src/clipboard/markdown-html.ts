import { unified } from 'unified'
import remarkParse from 'remark-parse'
import remarkGfm from 'remark-gfm'
import remarkRehype from 'remark-rehype'
import rehypeStringify from 'rehype-stringify'
import { sanitizeHtml } from './sanitize'

const processor = unified()
  .use(remarkParse)
  .use(remarkGfm)
  .use(remarkRehype, { allowDangerousHtml: false })
  .use(rehypeStringify)

/**
 * Renders a whole markdown document to sanitised HTML, the form rich editors
 * (Confluence, Word, Outlook) read from the clipboard. Raw HTML embedded in the
 * markdown is dropped rather than passed through, matching the editor's policy.
 */
export function markdownToHtml(markdown: string): string {
  const rendered = String(processor.processSync(markdown))
  return sanitizeHtml(rendered)
}
