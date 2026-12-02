import DOMPurify from 'dompurify'

/**
 * Strips scripts, event handlers and dangerous URLs from HTML before it goes
 * on the clipboard. Document content is untrusted, so every rendered string
 * passes through here. `data:image/...` sources are kept so inlined images survive.
 */
export function sanitizeHtml(html: string): string {
  return DOMPurify.sanitize(html, {
    USE_PROFILES: { html: true },
    ADD_ATTR: ['align'],
  })
}
