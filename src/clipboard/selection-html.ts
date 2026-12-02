/**
 * Serialises a cloned DOM fragment (from a selection's `Range.cloneContents()`)
 * to an HTML string, without touching the live document.
 */
export function fragmentToHtml(fragment: DocumentFragment): string {
  const holder = document.createElement('div')
  holder.append(fragment.cloneNode(true))
  return holder.innerHTML
}
