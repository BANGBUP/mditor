import { sanitizeHtml } from './sanitize'

/**
 * Rewrites every HTML table into a rectangular grid of single-line cells.
 *
 * Rich tables (e.g. copied from Confluence) use merged cells (rowspan/colspan)
 * and multi-paragraph cell content that GFM markdown cannot represent, so a
 * direct conversion misaligns the columns. This expands each merged cell into
 * plain filler cells and flattens cell content to one line, so the table stays
 * a clean rectangle — merges become blank cells, but columns line up.
 *
 * The pasted HTML is untrusted, so it is sanitised first (scripts, event handlers
 * and dangerous URLs removed), and merged-cell expansion is bounded so a crafted
 * `rowspan`/`colspan` cannot blow up CPU or memory.
 */
export function normalizeTables(html: string): string {
  if (!/<table\b/i.test(html) || typeof DOMParser === 'undefined') return html
  const doc = new DOMParser().parseFromString(sanitizeHtml(html), 'text/html')
  doc.querySelectorAll('table').forEach(normalizeTable)
  return doc.body.innerHTML
}

/** A raw colspan/rowspan is read as an attribute string, so it skips the DOM's
 *  own clamping; bound it here against a crafted value like `rowspan="99999"`.
 *  A merge wider/taller than this is meaningless in a markdown table anyway. */
const MAX_SPAN = 100
/** Caps the rebuilt grid so a pathological paste can't materialise a huge table;
 *  real markdown tables stay far below these bounds. */
const MAX_COLS = 256
const MAX_ROWS = 10000

function spanOf(raw: string | null): number {
  return Math.min(MAX_SPAN, Math.max(1, Number.parseInt(raw ?? '1', 10) || 1))
}

interface Cell {
  readonly text: string
}

/** Collapses a cell's block/line structure into a single trimmed line. */
function flatten(cell: Element): string {
  const clone = cell.cloneNode(true) as Element
  clone.querySelectorAll('br').forEach((br) => br.replaceWith(' '))
  clone.querySelectorAll('p, div, li').forEach((block) => block.append(' '))
  return (clone.textContent ?? '').replace(/\s+/g, ' ').trim()
}

function normalizeTable(table: HTMLTableElement): void {
  const rows: Cell[][] = []
  const taken: boolean[][] = []
  const mark = (r: number, c: number): void => {
    ;(taken[r] ??= [])[c] = true
  }
  const place = (r: number, c: number, cell: Cell): void => {
    ;(rows[r] ??= [])[c] = cell
  }

  Array.from(table.rows).forEach((tr, r) => {
    if (r >= MAX_ROWS) return
    let c = 0
    Array.from(tr.cells).forEach((cell) => {
      while (taken[r]?.[c]) c += 1
      if (c >= MAX_COLS) return
      const value: Cell = { text: flatten(cell) }
      const colspan = spanOf(cell.getAttribute('colspan'))
      const rowspan = spanOf(cell.getAttribute('rowspan'))
      for (let i = 0; i < rowspan && r + i < MAX_ROWS; i += 1) {
        for (let j = 0; j < colspan && c + j < MAX_COLS; j += 1) {
          mark(r + i, c + j)
          place(r + i, c + j, i === 0 && j === 0 ? value : { text: '' })
        }
      }
      c += colspan
    })
  })

  const width = Math.min(MAX_COLS, rows.reduce((max, row) => Math.max(max, row.length), 0))
  if (width === 0) return
  const empty: Cell = { text: '' }
  const rectangular = rows.map((row) => Array.from({ length: width }, (_unused, c) => row[c] ?? empty))

  rebuild(table, rectangular)
}

/**
 * Replaces the table's contents with one clean tbody. GFM markdown allows a
 * single header row, so only the first row becomes header cells; any further
 * header rows the source had (e.g. a second merged header band) degrade to
 * ordinary body rows. Keeping every row in one tbody stops the editor from
 * splitting the paste into separate tables.
 */
function rebuild(table: HTMLTableElement, rows: readonly Cell[][]): void {
  const doc = table.ownerDocument
  const makeRow = (cells: readonly Cell[], header: boolean): HTMLTableRowElement => {
    const tr = doc.createElement('tr')
    for (const cell of cells) {
      const el = doc.createElement(header ? 'th' : 'td')
      el.textContent = cell.text
      tr.append(el)
    }
    return tr
  }

  const tbody = doc.createElement('tbody')
  rows.forEach((row, index) => tbody.append(makeRow(row, index === 0)))
  table.replaceChildren(tbody)
}
