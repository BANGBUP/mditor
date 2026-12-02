import { describe, expect, it } from 'vitest'
import { classifyLink } from '../../../src/security/url-policy'

describe('classifyLink', () => {
  it('opens web and mail links externally', () => {
    expect(classifyLink('https://example.com')).toEqual({ kind: 'external', url: 'https://example.com' })
    expect(classifyLink(' mailto:a@b.c ')).toEqual({ kind: 'external', url: 'mailto:a@b.c' })
  })

  it('opens markdown files in mditor', () => {
    expect(classifyLink('../notes/다음.md#제목')).toEqual({ kind: 'markdown', href: '../notes/다음.md#제목' })
    expect(classifyLink('C:/docs/readme.markdown')).toEqual({ kind: 'markdown', href: 'C:/docs/readme.markdown' })
  })

  it('handles in-document anchors', () => {
    expect(classifyLink('#section')).toEqual({ kind: 'anchor', id: 'section' })
  })

  it('blocks everything else', () => {
    for (const href of ['\\\\attacker\\s\\x.md', '//attacker/s/x.md', '%5C%5Chost%5Cs%5Cx.md', 'javascript:alert(1)', 'file:///C:/Windows/system32/calc.exe', 'run.exe', '', 'data:text/html,x', 'ms-settings:']) {
      expect(classifyLink(href)).toEqual({ kind: 'blocked' })
    }
  })
})
