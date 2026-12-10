/**
 * Decides whether a paste is markdown source that the WYSIWYG editor should
 * render (with an option to keep it as a raw code block instead).
 */

/** Only the start of a very large paste is inspected. */
const MAX_SCAN_LINES = 400

// Every pattern is anchored or bounded, so each line is checked in linear time.
const STRONG: readonly RegExp[] = [
  /^#{1,6}[ \t]+\S/, // heading
  /^(?:```|~~~)/, // code fence
  /^\|?[ \t]*:?-{3,}:?[ \t]*(?:\|[ \t]*:?-{3,}:?[ \t]*)+\|?[ \t]*$/, // table separator
]

const WEAK: readonly RegExp[] = [
  /^[ \t]{0,3}[-*+][ \t]+\S/, // bullet item
  /^[ \t]{0,3}\d{1,9}[.)][ \t]+\S/, // numbered item
  /^>[ \t]?\S/, // blockquote
  /\*\*[^*\n]{1,200}\*\*/, // bold
  /`[^`\n]{1,200}`/, // inline code
  /\[[^\]\n]{1,200}\]\([^)\s]{1,500}\)/, // link
]

/** True when the text reads as markdown: one block marker (heading, fence,
 *  table), or at least two lighter signals (list items, bold, links…). */
export function looksLikeMarkdown(text: string): boolean {
  const lines = text.split('\n', MAX_SCAN_LINES)
  let weak = 0
  for (const line of lines) {
    if (STRONG.some((re) => re.test(line))) return true
    weak += WEAK.filter((re) => re.test(line)).length
    if (weak >= 2) return true
  }
  return false
}

export interface PasteData {
  readonly text: string
  readonly html: string
  /** VS Code's `vscode-editor-data` flavour (JSON with the editor `mode`). */
  readonly vscode: string
}

function vscodeMode(raw: string): string | null {
  if (!raw) return null
  try {
    const data: unknown = JSON.parse(raw)
    const mode = (data as { mode?: unknown } | null)?.mode
    return typeof mode === 'string' ? mode : null
  } catch {
    return null
  }
}

/**
 * The markdown to render for this paste, or null to leave it to the default
 * paste. Taken: markdown copied from a VS Code markdown editor (which would
 * otherwise become one code block), and plain text that reads as markdown.
 * Rich HTML pastes keep their own formatting; code in other languages stays code.
 */
export function markdownPasteSource(data: PasteData): string | null {
  const text = data.text.replace(/\r\n?/g, '\n')
  if (text.trim() === '') return null
  const mode = vscodeMode(data.vscode)
  if (mode !== null) return mode === 'markdown' ? text : null
  if (data.html.trim() !== '') return null
  return looksLikeMarkdown(text) ? text : null
}
