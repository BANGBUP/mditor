import { Slice, type Node as ProseNode } from '@milkdown/kit/prose/model'
import { TextSelection, type EditorState, type Transaction } from '@milkdown/kit/prose/state'
import type { EditorView } from '@milkdown/kit/prose/view'
import { markdownPasteSource } from '../clipboard/markdown-detect'
import { showPasteChip } from '../ui/paste-chip'

/** Markdown text → editor document (Milkdown's parser). */
export type MarkdownParser = (markdown: string) => ProseNode

/** What a markdown paste inserted, so it can be swapped for its source. */
export interface PastedMarkdown {
  readonly from: number
  readonly to: number
  readonly markdown: string
  /** The document right after the paste, including what plugins appended
   *  then (e.g. a trailing empty line); the swap only applies to it. */
  readonly doc: ProseNode
}

interface PastePlan {
  readonly tr: Transaction
  readonly from: number
  readonly to: number
}

/** Builds (without dispatching) the transaction that renders `markdown` at the
 *  selection, or null if it renders to nothing. */
export function planMarkdownPaste(state: EditorState, parse: MarkdownParser, markdown: string): PastePlan | null {
  const parsed = parse(markdown)
  if (parsed.content.size === 0 || parsed.textContent.trim() === '') return null
  const { $from, empty } = state.selection
  // On an empty line whose container accepts these blocks as they are, they
  // replace the line (a heading stays a heading). Elsewhere — inside text, a
  // table cell, a list item's first line — the outer blocks open and merge.
  if (empty && $from.depth > 0 && $from.parent.isTextblock && $from.parent.content.size === 0) {
    const index = $from.index(-1)
    if ($from.node(-1).canReplace(index, index + 1, parsed.content)) {
      const from = $from.before()
      const after = $from.after()
      const tr = state.tr.replaceWith(from, after, parsed.content)
      const to = tr.mapping.map(after, 1)
      tr.setSelection(TextSelection.near(tr.doc.resolve(to), -1)).scrollIntoView()
      return { tr, from, to }
    }
  }
  const start = state.selection.from
  const tr = state.tr.replaceSelection(Slice.maxOpen(parsed.content)).scrollIntoView()
  return { tr, from: tr.mapping.map(start, -1), to: tr.selection.to }
}

/** Renders `markdown` at the selection. Returns the inserted range, or null if
 *  it rendered to nothing. */
export function pasteMarkdown(view: EditorView, parse: MarkdownParser, markdown: string): PastedMarkdown | null {
  const plan = planMarkdownPaste(view.state, parse, markdown)
  if (!plan) return null
  view.dispatch(plan.tr)
  return { from: plan.from, to: plan.to, markdown, doc: view.state.doc }
}

/** True when a markdown code block can stand at `pos` without breaking its
 *  container — never inside a table, whose cells hold only one paragraph. */
export function canHoldCodeBlock(doc: ProseNode, pos: number): boolean {
  const codeBlock = doc.type.schema.nodes.code_block
  if (!codeBlock) return false
  const $pos = doc.resolve(pos)
  for (let depth = $pos.depth; depth >= 0; depth -= 1) {
    const node = $pos.node(depth)
    if (node.type.spec.tableRole) return false
    const index = $pos.index(depth)
    if (node.canReplaceWith(index, index, codeBlock)) return true
  }
  return false
}

/** Replaces a just-pasted range with one `markdown` code block holding the
 *  source text. False when the document changed since (positions are stale)
 *  or a code block cannot stand there. */
export function revertToCodeBlock(view: EditorView, pasted: PastedMarkdown): boolean {
  const { state } = view
  const codeBlock = state.schema.nodes.code_block
  if (!codeBlock || state.doc !== pasted.doc || !canHoldCodeBlock(state.doc, pasted.from)) return false
  const source = pasted.markdown.replace(/\n+$/, '')
  const node = codeBlock.create({ language: 'markdown' }, source ? state.schema.text(source) : null)
  view.dispatch(state.tr.replaceRangeWith(pasted.from, pasted.to, node).scrollIntoView())
  return true
}

/**
 * Pasting markdown source (from a VS Code markdown editor, or plain text that
 * reads as markdown) renders it, then offers a chip to keep it as a raw
 * markdown code block instead (not inside tables, where a code block cannot
 * go). Other pastes are left to the editor. Returns a teardown.
 */
export function installMarkdownPaste(
  view: EditorView,
  root: HTMLElement,
  parse: MarkdownParser,
  onError: (error: unknown) => void,
): () => void {
  let dismissChip: (() => void) | null = null

  const offerChip = (pasted: PastedMarkdown): void => {
    if (!canHoldCodeBlock(pasted.doc, pasted.from)) return
    const at = view.coordsAtPos(pasted.to)
    dismissChip = showPasteChip({ x: at.left, y: at.bottom }, '원문 코드 블록으로 바꾸기', () => {
      if (revertToCodeBlock(view, pasted)) view.focus()
    })
  }

  const onPaste = (event: ClipboardEvent): void => {
    const data = event.clipboardData
    if (!data || view.state.selection.$from.parent.type.spec.code) return
    const markdown = markdownPasteSource({
      text: data.getData('text/plain'),
      html: data.getData('text/html'),
      vscode: data.getData('vscode-editor-data'),
    })
    if (markdown === null) return
    let plan: PastePlan | null
    try {
      plan = planMarkdownPaste(view.state, parse, markdown)
    } catch (error) {
      // Nothing was prevented, so the editor's own paste still runs.
      onError(error)
      return
    }
    if (!plan) return
    // Claim the paste before dispatching, so an error after it cannot let the
    // default paste insert the text a second time.
    event.preventDefault()
    event.stopImmediatePropagation()
    dismissChip?.()
    dismissChip = null
    try {
      view.dispatch(plan.tr)
      offerChip({ from: plan.from, to: plan.to, markdown, doc: view.state.doc })
    } catch (error) {
      onError(error)
    }
  }

  // Capture phase: ahead of the editor's own paste (which turns VS Code text into a code block).
  root.addEventListener('paste', onPaste, true)
  return () => {
    root.removeEventListener('paste', onPaste, true)
    dismissChip?.()
  }
}
