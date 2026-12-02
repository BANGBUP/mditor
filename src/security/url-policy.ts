/** What clicking a link in a document should do. */
export type LinkAction =
  | { readonly kind: 'external'; readonly url: string }
  | { readonly kind: 'markdown'; readonly href: string }
  | { readonly kind: 'anchor'; readonly id: string }
  | { readonly kind: 'blocked' }

const MARKDOWN_TARGET = /\.(md|markdown|mdown|mkd)$/i

export function classifyLink(rawHref: string): LinkAction {
  const href = rawHref.trim()
  if (href === '') return { kind: 'blocked' }
  if (href.startsWith('#')) return { kind: 'anchor', id: href.slice(1) }
  if (/^(https?:\/\/|mailto:)/i.test(href)) return { kind: 'external', url: href }
  if (/^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(href) && !/^[a-zA-Z]:[\\/]/.test(href)) return { kind: 'blocked' }
  // Network paths (also percent-encoded) would leak Windows credentials to the host.
  if (/^([\\/]|%5c|%2f){2}/i.test(href)) return { kind: 'blocked' }
  const target = href.split(/[?#]/)[0]
  return MARKDOWN_TARGET.test(target) ? { kind: 'markdown', href } : { kind: 'blocked' }
}
