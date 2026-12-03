import type { Grid } from './compute'

const looksLikeRow = (line: string): boolean => line.includes('|') && line.trim() !== ''

function splitRow(line: string): string[] {
  let body = line.trim()
  if (body.startsWith('|')) body = body.slice(1)
  if (body.endsWith('|')) body = body.slice(0, -1)
  // Split on unescaped pipes only, then restore any escaped `\|` inside a cell.
  return body.split(/(?<!\\)\|/).map((cell) => cell.replace(/\\\|/g, '|').trim())
}

function isSeparator(line: string): boolean {
  const cells = splitRow(line)
  return cells.length > 0 && cells.every((cell) => /^:?-+:?$/.test(cell))
}

export interface MarkdownTable {
  /** First and last line indexes of the whole block (header..last body row). */
  readonly start: number
  readonly end: number
  /** Header + body rows (the separator line is dropped), normalised to width. */
  readonly grid: Grid
}

/** Locates the GFM table block containing `cursorLine` and parses it, or null. */
export function tableAround(lines: readonly string[], cursorLine: number): MarkdownTable | null {
  if (!lines[cursorLine] || !looksLikeRow(lines[cursorLine])) return null
  let start = cursorLine
  let end = cursorLine
  while (start > 0 && looksLikeRow(lines[start - 1])) start -= 1
  while (end < lines.length - 1 && looksLikeRow(lines[end + 1])) end += 1
  // A table is a header, a separator, then zero or more body rows.
  if (end - start < 1 || !isSeparator(lines[start + 1])) return null

  const header = splitRow(lines[start])
  const width = header.length
  const normalise = (cells: string[]): string[] =>
    Array.from({ length: width }, (_, i) => cells[i] ?? '')
  const grid: string[][] = [normalise(header)]
  for (let row = start + 2; row <= end; row += 1) grid.push(normalise(splitRow(lines[row])))
  return { start, end, grid }
}

/** Renders one row of cells as a GFM table line. A `|` inside a cell (unescaped
 *  by splitRow on the way in) is escaped again so the row keeps its columns. */
export function rowToMarkdown(cells: readonly string[]): string {
  return `| ${cells.map((cell) => cell.replace(/\|/g, '\\|')).join(' | ')} |`
}
