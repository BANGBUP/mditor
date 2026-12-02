/** A named group of characters shown together in the symbol palette. */
export interface SymbolGroup {
  readonly name: string
  readonly chars: readonly string[]
}

/** Symbols commonly used in internal markdown docs: checkboxes, diagrams, arrows. */
export const SYMBOL_GROUPS: readonly SymbolGroup[] = [
  { name: '체크·상태', chars: ['☐', '☑', '☒', '✓', '✔', '✗', '✘', '●', '○', '◉', '■', '□', '▪', '▫', '★', '☆', '⚠', 'ℹ'] },
  { name: '화살표', chars: ['→', '←', '↑', '↓', '↔', '⇒', '⇐', '⇔', '▶', '◀', '▲', '▼', '➤', '↳', '↲', '⟶'] },
  { name: '구성도 (선)', chars: ['─', '│', '┌', '┐', '└', '┘', '├', '┤', '┬', '┴', '┼', '╭', '╮', '╰', '╯'] },
  { name: '구성도 (이중선)', chars: ['═', '║', '╔', '╗', '╚', '╝', '╠', '╣', '╦', '╩', '╬'] },
  { name: '글머리·구분', chars: ['•', '·', '‣', '◦', '—', '–', '…', '«', '»', '‹', '›', '§', '¶', '※', '✱', '✦'] },
  { name: '수학·단위', chars: ['±', '×', '÷', '≈', '≤', '≥', '≠', '∞', '∑', '√', '°', '′', '″', '㎲', 'µ', 'Ω', '℃', '℉', '™', '©', '®'] },
]
