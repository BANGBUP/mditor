import { findMatches, type Match } from './find'

/** Immutable state of the find/replace bar. `current` indexes `matches`, or -1. */
export interface FindState {
  readonly query: string
  readonly replace: string
  readonly caseSensitive: boolean
  readonly matches: readonly Match[]
  readonly current: number
}

export function emptyFind(): FindState {
  return { query: '', replace: '', caseSensitive: false, matches: [], current: -1 }
}

/** Recomputes matches against `text` for the given query, keeping other fields. */
export function withQuery(state: FindState, query: string, text: string): FindState {
  const matches = findMatches(text, query, { caseSensitive: state.caseSensitive })
  return { ...state, query, matches, current: matches.length ? 0 : -1 }
}

export function withReplace(state: FindState, replace: string): FindState {
  return { ...state, replace }
}

/** Toggles case sensitivity and recomputes matches against `text`. */
export function withCaseSensitive(state: FindState, caseSensitive: boolean, text: string): FindState {
  const matches = findMatches(text, state.query, { caseSensitive })
  return { ...state, caseSensitive, matches, current: matches.length ? 0 : -1 }
}

/** Index of the next match, wrapping past the end; -1 when there are none. */
export function nextIndex(state: FindState): number {
  if (state.matches.length === 0) return -1
  return (state.current + 1) % state.matches.length
}

/** Index of the previous match, wrapping past the start; -1 when there are none. */
export function prevIndex(state: FindState): number {
  if (state.matches.length === 0) return -1
  return (state.current - 1 + state.matches.length) % state.matches.length
}

export function withCurrent(state: FindState, current: number): FindState {
  return { ...state, current }
}

/**
 * Replaces every match in `text` with `replacement`, right to left so earlier
 * offsets stay valid. The input string is not mutated.
 */
export function applyReplaceAll(text: string, matches: readonly Match[], replacement: string): string {
  let out = text
  for (let i = matches.length - 1; i >= 0; i -= 1) {
    const { from, to } = matches[i]
    out = out.slice(0, from) + replacement + out.slice(to)
  }
  return out
}
