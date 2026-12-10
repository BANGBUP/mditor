import type { Break, Nodes, Parents, Root } from 'mdast'
import { defaultHandlers, type Handle } from 'mdast-util-to-markdown'

/**
 * GFM table cells are one line each, so a line break inside a cell is written
 * as `<br>` (the convention GitHub, Confluence exports and most editors use).
 * remark parses that `<br>` as raw HTML, which the editor would show literally;
 * these helpers map it to a real line break on the way in and back on the way out.
 */

const BR = /^<br\s*\/?>$/i

const isParent = (node: Nodes): node is Parents => 'children' in node

/** Replaces `<br>` HTML nodes under `node` (already inside a cell) with breaks. */
function convertIn(node: Parents): void {
  node.children = node.children.map((child) => {
    if (child.type === 'html' && BR.test(child.value.trim())) return { type: 'break' } satisfies Break
    if (isParent(child)) convertIn(child)
    return child
  }) as typeof node.children
}

/** Drops line breaks at the end of a cell: they show nothing and would not
 *  survive a save, so keeping them makes consecutive saves differ. */
function trimTrailingBreaks(cell: Parents): void {
  let end = cell.children.length
  while (end > 0 && cell.children[end - 1].type === 'break') end -= 1
  cell.children = cell.children.slice(0, end) as typeof cell.children
}

function visitCells(node: Nodes): void {
  if (node.type === 'tableCell') {
    convertIn(node)
    trimTrailingBreaks(node)
  } else if (isParent(node)) node.children.forEach(visitCells)
}

/** remark plugin: `<br>` inside a table cell becomes a line break. */
export function cellBrToBreak() {
  return (tree: Root): void => visitCells(tree)
}

/** True when only line breaks follow `node` among its siblings. */
function onlyBreaksAfter(node: Nodes, parent: Parents | undefined): boolean {
  if (!parent) return false
  const siblings: readonly Nodes[] = parent.children
  const index = siblings.indexOf(node)
  return index >= 0 && siblings.slice(index + 1).every((sibling) => sibling.type === 'break')
}

/** remark-stringify handler: a line break in a table cell is written as `<br>`
 *  (trailing ones are dropped, as on load); anywhere else it is the usual hard break. */
export const breakHandler: Handle = (node, parent, state, info) => {
  if (!state.stack.includes('tableCell')) return defaultHandlers.break(node, parent, state, info)
  return parent?.type === 'tableCell' && onlyBreaksAfter(node, parent) ? '' : '<br>'
}
