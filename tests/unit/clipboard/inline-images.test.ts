import { describe, expect, it } from 'vitest'
import { inlineImages } from '../../../src/clipboard/inline-images'

describe('inlineImages', () => {
  it('replaces a local image src with the resolved data URI', async () => {
    const html = '<p>a</p><img src="assets/pic.png" alt="그림">'
    const out = await inlineImages(html, async (src) =>
      src === 'assets/pic.png' ? 'data:image/png;base64,AAAA' : null,
    )
    expect(out).toContain('src="data:image/png;base64,AAAA"')
    expect(out).toContain('alt="그림"')
  })

  it('processes every image', async () => {
    const html = '<img src="a.png"><img src="b.png">'
    const out = await inlineImages(html, async (src) => `data:image/png;base64,${src}`)
    expect(out).toContain('src="data:image/png;base64,a.png"')
    expect(out).toContain('src="data:image/png;base64,b.png"')
  })

  it('leaves HTML without images untouched', async () => {
    const html = '<p><strong>bold</strong></p>'
    expect(await inlineImages(html, async () => 'x')).toBe(html)
  })

  it('drops an image the resolver rejects with null', async () => {
    const html = '<p>x</p><img src="https://remote/x.png">'
    const out = await inlineImages(html, async () => null)
    expect(out).not.toContain('<img')
    expect(out).toContain('<p>x</p>')
  })

  it('keeps a src the resolver returns unchanged (e.g. an allowed remote url)', async () => {
    const html = '<img src="https://remote/x.png">'
    const out = await inlineImages(html, async (src) => src)
    expect(out).toContain('src="https://remote/x.png"')
  })

  it('drops only the image whose resolver throws', async () => {
    const html = '<img src="good.png"><img src="bad.png">'
    const out = await inlineImages(html, async (src) => {
      if (src === 'bad.png') throw new Error('nope')
      return 'data:image/png;base64,ok'
    })
    expect(out).toContain('data:image/png;base64,ok')
    expect(out).not.toContain('bad.png')
  })
})
