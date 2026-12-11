import { api, shell } from '../platform'
import { classifyLink } from '../security/url-policy'
import { t } from '../i18n'

export interface LinkDeps {
  readonly docPath: () => string | null
  readonly info: (text: string) => void
  readonly report: (error: unknown) => void
}

/**
 * Links never navigate the webview. Ctrl+click follows them according to the URL
 * policy: web/mail links open in the browser, markdown files in a new mditor window.
 */
export function installLinkHandler(host: HTMLElement, deps: LinkDeps): void {
  host.addEventListener(
    'click',
    (e) => {
      const anchor = (e.target as Element | null)?.closest?.('a[href]')
      if (!anchor) return
      e.preventDefault()
      if (!(e.ctrlKey || e.metaKey)) return
      e.stopPropagation()
      follow(anchor.getAttribute('href') ?? '', deps)
    },
    { capture: true },
  )
}

function follow(href: string, deps: LinkDeps): void {
  const action = classifyLink(href)
  switch (action.kind) {
    case 'external':
      shell.openExternal(action.url).catch(deps.report)
      return
    case 'markdown': {
      const base = deps.docPath()
      if (!base) {
        deps.info(t().app.relativeLinkNeedsSave)
        return
      }
      api.openLink(base, action.href).catch(deps.report)
      return
    }
    case 'anchor': {
      const target = document.getElementById(decodeURIComponent(action.id))
      if (target) target.scrollIntoView({ behavior: 'smooth', block: 'start' })
      return
    }
    case 'blocked':
      deps.info(t().app.linkBlocked)
  }
}
