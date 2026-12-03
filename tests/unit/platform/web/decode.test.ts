import { describe, expect, it } from 'vitest'
import { detectFormat, encodeDocument, hashBytes } from '../../../../src/platform/web/decode'
import { DEFAULT_FORMAT } from '../../../../src/ipc/schemas'

const utf8 = (s: string): Uint8Array => new TextEncoder().encode(s)

describe('detectFormat', () => {
  it('reads plain UTF-8 with LF endings', () => {
    const out = detectFormat(utf8('# 제목\n본문'))
    expect(out.text).toBe('# 제목\n본문')
    expect(out.format.encoding).toBe('utf-8')
    expect(out.format.bom).toBe(false)
    expect(out.format.eol).toBe('lf')
    expect(out.lossy).toBe(false)
  })

  it('records CRLF endings and normalises the text to LF', () => {
    const out = detectFormat(utf8('a\r\nb\r\nc'))
    expect(out.text).toBe('a\nb\nc')
    expect(out.format.eol).toBe('crlf')
  })

  it('strips a UTF-8 BOM and records it', () => {
    const bytes = new Uint8Array([0xef, 0xbb, 0xbf, ...utf8('hi')])
    const out = detectFormat(bytes)
    expect(out.text).toBe('hi')
    expect(out.format.bom).toBe(true)
    expect(out.format.encoding).toBe('utf-8')
  })

  it('decodes UTF-16LE by its BOM', () => {
    const bytes = new Uint8Array([0xff, 0xfe, 0x48, 0x00, 0x69, 0x00])
    const out = detectFormat(bytes)
    expect(out.text).toBe('Hi')
    expect(out.format.encoding).toBe('utf-16le')
    expect(out.format.bom).toBe(true)
  })

  it('falls back to EUC-KR when the bytes are not valid UTF-8', () => {
    // '한' in EUC-KR is 0xC7 0xD1, which is not a valid UTF-8 sequence.
    const out = detectFormat(new Uint8Array([0xc7, 0xd1]))
    expect(out.format.encoding).toBe('euc-kr')
    expect(out.text).toBe('한')
    expect(out.lossy).toBe(false)
  })

  it('flags lossy when decoding yields the replacement character', () => {
    const out = detectFormat(new Uint8Array([0xff, 0x00, 0x01]))
    expect(out.lossy).toBe(true)
  })
})

describe('encodeDocument', () => {
  it('re-applies CRLF endings', () => {
    const bytes = encodeDocument('a\nb', { ...DEFAULT_FORMAT, eol: 'crlf' })
    expect(new TextDecoder().decode(bytes)).toBe('a\r\nb')
  })

  it('adds a UTF-8 BOM when the format asks for one', () => {
    const bytes = encodeDocument('hi', { ...DEFAULT_FORMAT, bom: true })
    expect(bytes[0]).toBe(0xef)
    expect(bytes[1]).toBe(0xbb)
    expect(bytes[2]).toBe(0xbf)
  })

  it('writes UTF-8 bytes even for a non-UTF-8 origin format', () => {
    const bytes = encodeDocument('한', { encoding: 'euc-kr', bom: false, eol: 'lf' })
    expect(new TextDecoder('utf-8', { fatal: true }).decode(bytes)).toBe('한')
  })
})

describe('hashBytes', () => {
  it('is deterministic and sensitive to content', async () => {
    const a = await hashBytes(utf8('hello'))
    const b = await hashBytes(utf8('hello'))
    const c = await hashBytes(utf8('world'))
    expect(a).toBe(b)
    expect(a).not.toBe(c)
    expect(a).toMatch(/^[0-9a-f]{64}$/)
  })
})
