import { describe, expect, it } from 'vitest'
import * as D from '../../../src/state/document'
import { DEFAULT_FORMAT, toAppError, type DocPayload } from '../../../src/ipc/schemas'
import { paginate } from '../../../src/paging/paginate'
import { normalize } from '../helpers/milkdown'

const payload: DocPayload = {
  path: 'C:\\d\\a.md',
  text: '- [ ] x\n\nhello\n',
  format: { encoding: 'euc-kr', bom: false, eol: 'crlf' },
  hash: 'h',
  lossy: false,
}

/** Mounts the current page in a headless Milkdown, like the controller does. */
async function mount(doc: D.DocState): Promise<D.DocState> {
  return D.sessionStarted(doc, doc.mode === 'source' ? doc.original : await normalize(D.editorInput(doc)))
}

describe('document state', () => {
  it('starts pristine and untitled', () => {
    const doc = D.emptyDoc()
    expect(D.isDirty(doc)).toBe(false)
    expect(D.isPristineUntitled(doc)).toBe(true)
    expect(D.windowTitle(doc)).toMatch(/^제목 없음 - mditor \d/)
  })

  it('is clean right after loading even though the editor normalised the text', async () => {
    const doc = await mount(D.loaded(payload, 'wysiwyg'))
    expect(doc.baseline).toBe('* [ ] x\n\nhello\n')
    expect(D.isDirty(doc)).toBe(false)
    expect(D.textToSave(doc)).toBe(payload.text)
    expect(D.displayName(doc)).toBe('a.md')
  })

  it('tracks edits immutably and preserves untouched blocks on save', async () => {
    const start = await mount(D.loaded(payload, 'wysiwyg'))
    const next = D.edited(start, '* [ ] x\n\nhello world\n')
    expect(next).not.toBe(start)
    expect(D.edited(next, next.current)).toBe(next)
    expect(D.isDirty(next)).toBe(true)
    expect(D.windowTitle(next)).toMatch(/^● a\.md - mditor \d/)
    const text = D.textToSave(next)
    expect(text).toBe('- [ ] x\n\nhello world\n')
    const after = D.saved(next, next, next.path!, text, next.format, 'h2')
    expect(D.isDirty(after)).toBe(false)
    expect(after.hash).toBe('h2')
    expect(after.format.encoding).toBe('euc-kr')
  })

  it('keeps edits typed while a save was running', async () => {
    const start = await mount(D.loaded(payload, 'wysiwyg'))
    const snapshot = D.edited(start, '* [ ] x\n\nhello A\n')
    const live = D.edited(snapshot, '* [ ] x\n\nhello AB\n')
    const after = D.saved(snapshot, live, payload.path, D.textToSave(snapshot), payload.format, 'h3')
    expect(D.isDirty(after)).toBe(true)
    expect(D.textToSave(after)).toBe('- [ ] x\n\nhello AB\n')
  })

  it('saves source mode text verbatim', () => {
    const doc = D.edited(D.loaded(payload, 'source'), 'raw *text*')
    expect(D.textToSave(doc)).toBe('raw *text*')
    expect(D.editorInput(D.loaded(payload, 'source'))).toBe(payload.text)
  })

  it('tracks disk changes', () => {
    const doc = D.loaded(payload, 'wysiwyg')
    expect(D.diskChanged(doc, true).disk).toBe('changed')
    expect(D.diskAcknowledged(D.diskChanged(doc, true)).disk).toBe('ok')
    const deleted = D.diskChanged(doc, false)
    expect(D.diskAcknowledged(deleted)).toBe(deleted)
    expect(D.isDirty(deleted)).toBe(true)
    expect(D.isEdited(deleted)).toBe(false)
  })

  it('opens gigantic files in source mode', () => {
    expect(D.modeFor('x'.repeat(D.LARGE_DOCUMENT_CHARS + 1), 'wysiwyg')).toBe('source')
    expect(D.modeFor('x', 'wysiwyg')).toBe('wysiwyg')
  })

  it('suggests a file name from the first heading', () => {
    expect(D.suggestedFileName(D.edited(D.emptyDoc(), 'intro\n\n## 회의: 12/2 정리?\n'))).toBe('회의 122 정리.md')
    expect(D.suggestedFileName(D.emptyDoc())).toBe('제목 없음.md')
    expect(D.suggestedFileName(D.loaded(payload, 'wysiwyg'))).toBe('a.md')
  })
})

describe('paged documents', () => {
  const section = (i: number) => `## 섹션 ${i}\n\n문단 [참조][ref] ${'가나다 '.repeat(4000).trim()}\n\n`
  const text = `# 큰 문서\n\n${Array.from({ length: 12 }, (_, i) => section(i)).join('')}[ref]: https://e.com\n`
  const big: DocPayload = { ...payload, text, format: DEFAULT_FORMAT }

  it('loads one page with the document-wide definitions appended for rendering', async () => {
    const doc = await mount(D.loaded(big, 'wysiwyg', 2))
    expect(doc.pages.length).toBe(paginate(text).length)
    expect(doc.pages.length).toBeGreaterThan(2)
    expect(D.editorInput(doc).endsWith('[ref]: https://e.com\n')).toBe(true)
    expect(D.isDirty(doc)).toBe(false)
    expect(D.textToSave(doc)).toBe(text)
  })

  it('edits on several pages are all saved, the rest stays byte-identical', async () => {
    let doc = await mount(D.loaded(big, 'wysiwyg', 1))
    doc = D.edited(doc, doc.current.replace('## 섹션', '## 바뀐 섹션'))
    doc = await mount(D.goToPage(doc, 3))
    expect(D.isDirty(doc)).toBe(true)
    doc = D.edited(doc, doc.current.replace(/문단 /, '수정된 문단 '))
    const saved = D.textToSave(doc)
    const p1 = doc.pages[1].text
    expect(p1.startsWith('## 바뀐 섹션')).toBe(true)
    // The edited paragraph's reference link resolved through the definition from the last page
    // (without it the editor would have escaped it to \[참조]\[ref]).
    expect(saved).toContain('수정된 문단 [참조](https://e.com)')
    expect(saved.replace('## 바뀐 섹션', '## 섹션').replace('수정된 문단 [참조](https://e.com)', '문단 [참조][ref]')).toBe(text)
  })

  it('switches modes keeping the position', async () => {
    const doc = await mount(D.loaded(big, 'wysiwyg', 3))
    const toSource = D.switchMode(doc, 'source', 0.5)
    expect(toSource.doc.pages.length).toBe(1)
    expect(toSource.doc.original).toBe(text)
    expect(toSource.scroll).toBeGreaterThan(0.2)
    const back = D.switchMode(toSource.doc, 'wysiwyg', toSource.scroll)
    expect(back.doc.page).toBe(3)
    expect(back.scroll).toBeGreaterThan(0.3)
    expect(back.scroll).toBeLessThan(0.7)
    expect(D.switchMode(D.loaded({ ...payload, text: '' }, 'source'), 'wysiwyg', 0).scroll).toBe(0)
    expect(D.switchMode(D.loaded({ ...payload, text: '' }, 'wysiwyg'), 'source', 0).scroll).toBe(0)
  })
})

describe('toAppError', () => {
  it('normalises errors', () => {
    expect(toAppError({ code: 'not_found', message: 'x' })).toEqual({ code: 'not_found', message: 'x' })
    expect(toAppError(new Error('boom'))).toEqual({ code: 'unknown', message: 'boom' })
    expect(toAppError('text')).toEqual({ code: 'unknown', message: 'text' })
  })
})
