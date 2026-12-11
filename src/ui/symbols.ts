import { t, type Messages } from '../i18n'

export type SymbolGroupId = keyof Messages['symbols']['groups']

/** A group of characters shown together in the symbol palette. */
export interface SymbolGroup {
  readonly id: SymbolGroupId
  readonly chars: readonly string[]
}

/** Symbols commonly used in internal markdown docs: checkboxes, diagrams, arrows. */
export const SYMBOL_GROUPS: readonly SymbolGroup[] = [
  { id: 'status', chars: ['☐', '☑', '☒', '✓', '✔', '✗', '✘', '●', '○', '◉', '■', '□', '▪', '▫', '★', '☆', '⚠', 'ℹ'] },
  { id: 'arrows', chars: ['→', '←', '↑', '↓', '↔', '⇒', '⇐', '⇔', '▶', '◀', '▲', '▼', '➤', '↳', '↲', '⟶'] },
  { id: 'lines', chars: ['─', '│', '┌', '┐', '└', '┘', '├', '┤', '┬', '┴', '┼', '╭', '╮', '╰', '╯'] },
  { id: 'doubleLines', chars: ['═', '║', '╔', '╗', '╚', '╝', '╠', '╣', '╦', '╩', '╬'] },
  { id: 'bullets', chars: ['•', '·', '‣', '◦', '—', '–', '…', '«', '»', '‹', '›', '§', '¶', '※', '✱', '✦'] },
  { id: 'math', chars: ['±', '×', '÷', '≈', '≤', '≥', '≠', '∞', '∑', '√', '°', '′', '″', '㎲', 'µ', 'Ω', '℃', '℉', '™', '©', '®'] },
]

/** A group's display name in the UI language. */
export function symbolGroupName(id: SymbolGroupId): string {
  return t().symbols.groups[id]
}
