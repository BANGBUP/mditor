import { Plugin, PluginKey, TextSelection } from '@milkdown/kit/prose/state'
import { DecorationSet, type EditorView } from '@milkdown/kit/prose/view'
import * as M from '../../search/model'
import { buildDecorations } from './decorations'
import { textMap, type TextMap } from './offsets'

export interface FindController {
  setQuery(query: string): void
  setReplace(text: string): void
  setCaseSensitive(on: boolean): void
  next(): void
  prev(): void
  replaceCurrent(): void
  replaceAll(): void
  clear(): void
}

/**
 * Adds find/replace to a live ProseMirror view: a plugin holds the match
 * highlights (mapped through edits), and replacements go through transactions.
 * `onState` is called whenever matches or the current index change, so the find
 * bar can show `current/total`.
 */
export function installFind(view: EditorView, onState: (state: M.FindState) => void): FindController {
  const key = new PluginKey<DecorationSet>('mditor-search')
  const plugin = new Plugin<DecorationSet>({
    key,
    state: {
      init: () => DecorationSet.empty,
      apply(tr, old) {
        const meta = tr.getMeta(key)
        if (meta) return meta as DecorationSet
        return old.map(tr.mapping, tr.doc)
      },
    },
    props: { decorations: (state) => key.getState(state) },
  })
  // Appended directly to the live view; Milkdown disposes it on crepe.destroy().
  view.updateState(view.state.reconfigure({ plugins: view.state.plugins.concat(plugin) }))

  let state = M.emptyFind()

  /** Updates highlights and scrolls to the current match in a single transaction. */
  const apply = (next: M.FindState, map: TextMap = textMap(view.state.doc)): void => {
    state = next
    const tr = view.state.tr.setMeta(key, buildDecorations(map, state.matches, state.current))
    const match = state.matches[state.current]
    if (match) {
      tr.setSelection(TextSelection.create(tr.doc, map.posAt(match.from), map.posAt(match.to))).scrollIntoView()
    }
    view.dispatch(tr)
    onState(state)
  }

  /** Recomputes matches for the current query against the live document (one walk). */
  const research = (): void => {
    const map = textMap(view.state.doc)
    apply(M.withQuery(state, state.query, map.text), map)
  }

  return {
    setQuery(query) {
      const map = textMap(view.state.doc)
      apply(M.withQuery(state, query, map.text), map)
    },
    setReplace(text) {
      state = M.withReplace(state, text)
    },
    setCaseSensitive(on) {
      const map = textMap(view.state.doc)
      apply(M.withCaseSensitive(state, on, map.text), map)
    },
    next() {
      apply(M.withCurrent(state, M.nextIndex(state)))
    },
    prev() {
      apply(M.withCurrent(state, M.prevIndex(state)))
    },
    replaceCurrent() {
      const match = state.matches[state.current]
      if (!match) return
      const map = textMap(view.state.doc)
      view.dispatch(view.state.tr.insertText(state.replace, map.posAt(match.from), map.posAt(match.to)))
      research()
    },
    replaceAll() {
      if (state.matches.length === 0) return
      const map = textMap(view.state.doc)
      const tr = view.state.tr
      for (let i = state.matches.length - 1; i >= 0; i -= 1) {
        const match = state.matches[i]
        tr.insertText(state.replace, map.posAt(match.from), map.posAt(match.to))
      }
      view.dispatch(tr)
      research()
    },
    clear() {
      state = M.emptyFind()
      view.dispatch(view.state.tr.setMeta(key, DecorationSet.empty))
      onState(state)
    },
  }
}
