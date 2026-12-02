/** Common surface of the WYSIWYG and source editors. */
export interface EditorHandle {
  getMarkdown(): string
  focus(): void
  /** Inserts text at the current selection (e.g. a picked symbol); works in table cells. */
  insertText(text: string): void
  /** Scroll position as a fraction 0..1, to keep the place across reloads. */
  getScroll(): number
  setScroll(fraction: number): void
  destroy(): Promise<void>
}

export interface EditorOptions {
  readonly root: HTMLElement
  readonly markdown: string
  readonly onChange: (markdown: string) => void
}
