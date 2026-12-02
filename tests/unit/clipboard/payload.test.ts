import { describe, expect, it } from 'vitest'
import { documentPayload, selectionPayload } from '../../../src/clipboard/payload'

const keepSrc = async (src: string) => src

describe('selectionPayload', () => {
  it('serialises a fragment and carries the plain text', async () => {
    const fragment = document.createDocumentFragment()
    const p = document.createElement('p')
    const strong = document.createElement('strong')
    strong.textContent = 'hi'
    p.append(strong)
    fragment.append(p)
    const payload = await selectionPayload(fragment, 'hi', keepSrc)
    expect(payload.html).toContain('<strong>hi</strong>')
    expect(payload.text).toBe('hi')
  })

  it('inlines images in the selection via the resolver', async () => {
    const fragment = document.createDocumentFragment()
    const img = document.createElement('img')
    img.setAttribute('src', 'asset://local/pic.png')
    fragment.append(img)
    const payload = await selectionPayload(fragment, '', async () => 'data:image/png;base64,ZZ')
    expect(payload.html).toContain('data:image/png;base64,ZZ')
  })

  it('removes scripts from the selection html', async () => {
    const fragment = document.createDocumentFragment()
    const script = document.createElement('script')
    script.textContent = 'window.__pwned=1'
    fragment.append(script)
    const payload = await selectionPayload(fragment, '', keepSrc)
    expect(payload.html).not.toContain('<script')
  })
})

describe('documentPayload', () => {
  it('renders the whole markdown to html and keeps markdown as text', async () => {
    const payload = await documentPayload('# 제목\n\n**굵게**', keepSrc)
    expect(payload.html).toContain('<h1>제목</h1>')
    expect(payload.html).toContain('<strong>굵게</strong>')
    expect(payload.text).toBe('# 제목\n\n**굵게**')
  })

  it('inlines document images through the resolver', async () => {
    const payload = await documentPayload('![x](assets/pic.png)', async () => 'data:image/png;base64,QQ')
    expect(payload.html).toContain('data:image/png;base64,QQ')
  })
})
